package it.gestionestipendio.watch.core

import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

/** Su Drive non c'è ancora il file: lo crea la PWA. */
class SyncFileMissing : Exception("Su Google Drive non ci sono ancora dati. Sincronizza prima dal telefono.")

private const val ACCESS = "accesso.json"

data class Snapshot(val state: FinanceState, val syncedAtMillis: Long)

/** Copia dei dati sull'orologio, letta da Drive e mai riscritta lì. Le chiamate di rete bloccano il thread. */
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

    val loggedIn: Boolean get() = synchronized(dataLock) { File(dir, ACCESS).exists() }

    /** Salva l'accesso ottenuto sul computer: vale da subito e sostituisce quello di prima. */
    fun connect(client: OAuthClient, refreshToken: String) = synchronized(dataLock) {
        write(ACCESS, buildJsonObject { put("id", client.id); put("secret", client.secret); put("refreshToken", refreshToken) }.toString())
        accessToken = null
    }

    private fun forgetLogin() {
        File(dir, ACCESS).delete()
        accessToken = null
    }

    private fun remember(token: AccessToken) {
        accessToken = token.value
        accessTokenExpiry = clock() + (token.expiresInSeconds - 60).coerceAtLeast(30) * 1000
    }

    private fun validToken(): String {
        synchronized(dataLock) { accessToken?.takeIf { clock() < accessTokenExpiry }?.let { return it } }
        val access = synchronized(dataLock) { readObject(ACCESS) } ?: throw LoginRequired()
        val token = try {
            auth.refresh(OAuthClient(access.text("id")!!, access.text("secret")!!), access.text("refreshToken")!!)
        } catch (e: LoginRequired) {
            synchronized(dataLock) { forgetLogin() }
            throw e
        }
        synchronized(dataLock) { remember(token) }
        return token.value
    }

    private fun payload(): JsonObject? = read("payload.json")?.let(::parsePayload)

    fun snapshot(): Snapshot? = synchronized(dataLock) {
        val payload = payload() ?: return null
        val syncedAt = readObject("synced.json")?.number("at")?.toLong() ?: 0L
        Snapshot(parseState(stateOf(payload)), syncedAt)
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
        val payload = parsePayload(drive.download(token, fileId))
        synchronized(dataLock) {
            write("payload.json", payload.toString())
            write("synced.json", buildJsonObject { put("at", clock()) }.toString())
        }
    }
}
