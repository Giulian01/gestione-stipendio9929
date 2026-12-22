package it.gestionestipendio.watch.core

import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.time.Instant
import kotlin.random.Random
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

/** Su Drive non c'è ancora il file: lo crea la PWA, mai l'orologio. */
class SyncFileMissing : Exception("Su Google Drive non ci sono ancora dati. Sincronizza prima dal telefono.")

data class Snapshot(
    val state: FinanceState,
    val syncedAtMillis: Long,
    /** Spese che esistono solo sull'orologio. */
    val waiting: Int,
)

/** Dati sull'orologio e sincronizzazione con Drive. Le chiamate di rete bloccano il thread. */
class WatchRepository(
    private val dir: File,
    private val auth: GoogleAuth = GoogleAuth(),
    private val drive: DriveApi = DriveApi(),
    private val clock: () -> Long = System::currentTimeMillis,
) {
    private val dataLock = Any()
    private val syncLock = Any()
    private var accessToken: String? = null
    private var accessTokenExpiry = 0L

    private fun read(name: String): String? = File(dir, name).takeIf { it.exists() }?.readText()

    /** Scrittura atomica: se l'orologio si spegne a metà resta la versione precedente. */
    private fun write(name: String, text: String) {
        dir.mkdirs()
        val temp = File(dir, "$name.tmp")
        temp.outputStream().use {
            it.write(text.toByteArray())
            it.fd.sync()
        }
        Files.move(temp.toPath(), File(dir, name).toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
    }

    private fun readObject(name: String): JsonObject? = read(name)?.let { Json.parseToJsonElement(it).jsonObject }

    var client: OAuthClient?
        get() = synchronized(dataLock) {
            readObject("client.json")?.let { OAuthClient(it.text("id")!!, it.text("secret")!!) }
        }
        set(value) = synchronized(dataLock) {
            if (value == client) return
            write("client.json", buildJsonObject { put("id", value!!.id); put("secret", value.secret) }.toString())
            // Un accesso concesso a un altro client non vale più
            forgetLogin()
        }

    val loggedIn: Boolean get() = synchronized(dataLock) { File(dir, "login.json").exists() }

    private fun forgetLogin() {
        File(dir, "login.json").delete()
        accessToken = null
    }

    fun startLogin(): DeviceCode = auth.requestDeviceCode(client ?: throw ClientRejected("mancante"))

    fun pollLogin(code: DeviceCode): PollResult {
        val result = auth.poll(client ?: throw ClientRejected("mancante"), code)
        if (result is PollResult.Granted) synchronized(dataLock) {
            val refresh = result.token.refreshToken ?: throw IOException("Google non ha concesso un accesso duraturo.")
            write("login.json", buildJsonObject { put("refreshToken", refresh) }.toString())
            remember(result.token)
        }
        return result
    }

    private fun remember(token: AccessToken) {
        accessToken = token.value
        accessTokenExpiry = clock() + (token.expiresInSeconds - 60).coerceAtLeast(30) * 1000
    }

    private fun validToken(): String {
        synchronized(dataLock) { accessToken?.takeIf { clock() < accessTokenExpiry }?.let { return it } }
        val refresh = synchronized(dataLock) { readObject("login.json")?.text("refreshToken") } ?: throw LoginRequired()
        val token = try {
            auth.refresh(client ?: throw ClientRejected("mancante"), refresh)
        } catch (e: LoginRequired) {
            synchronized(dataLock) { forgetLogin() }
            throw e
        }
        synchronized(dataLock) { remember(token) }
        return token.value
    }

    private fun payload(): JsonObject? = read("payload.json")?.let(::parsePayload)

    private fun pending(): List<PendingExpense> =
        read("pending.json")?.let { text -> Json.parseToJsonElement(text).jsonArray.map { PendingExpense.fromJson(it.jsonObject) } }.orEmpty()

    private fun writePending(items: List<PendingExpense>) = write("pending.json", JsonArray(items.map { it.toJson() }).toString())

    fun snapshot(): Snapshot? = synchronized(dataLock) {
        val payload = payload() ?: return null
        val pending = pending()
        val syncedAt = readObject("synced.json")?.number("at")?.toLong() ?: 0L
        Snapshot(parseState(withPending(payload, pending)), syncedAt, notUploaded(payload, pending))
    }

    /** Salva subito sull'orologio; il caricamento avviene con la prossima sincronizzazione. */
    fun add(input: NewExpense, today: java.time.LocalDate): PendingExpense = synchronized(dataLock) {
        val rules = payload()?.let { parseState(stateOf(it)).rules }.orEmpty()
        createExpense(input, today, rules, clock(), randomSuffix(4)).also { writePending(pending() + it) }
    }

    fun sync() {
        synchronized(syncLock) {
            try {
                syncOnce(validToken())
            } catch (e: HttpFailure) {
                if (e.status != 401) throw e
                synchronized(dataLock) { accessToken = null }
                syncOnce(validToken())
            }
        }
    }

    private fun syncOnce(token: String) {
        val fileId = drive.findFile(token) ?: throw SyncFileMissing()
        val remote = parsePayload(drive.download(token, fileId))
        val now = clock()
        val plan = synchronized(dataLock) {
            val plan = planSync(remote, pending(), newRevision(now, randomSuffix(6)), Instant.ofEpochMilli(now))
            // Salvata prima di caricare: se la risposta si perde, la prossima volta si sa quale versione cercare
            writePending(plan.pending)
            plan
        }
        plan.upload?.let { drive.upload(token, fileId, it.toString()) }
        synchronized(dataLock) {
            write("payload.json", plan.payload.toString())
            write("synced.json", buildJsonObject { put("at", now) }.toString())
        }
    }

    private fun randomSuffix(length: Int) =
        (1..length).map { "0123456789abcdefghijklmnopqrstuvwxyz"[Random.nextInt(36)] }.joinToString("")
}
