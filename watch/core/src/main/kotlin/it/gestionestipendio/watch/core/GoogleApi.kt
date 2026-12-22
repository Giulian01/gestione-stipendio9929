package it.gestionestipendio.watch.core

import java.io.IOException
import java.net.HttpURLConnection
import java.net.ProtocolException
import java.net.URI
import java.net.URLEncoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

private const val SCOPE = "https://www.googleapis.com/auth/drive.appdata"
private const val SYNC_FILENAME = "gestione-stipendio-sync.json"

/** L'accesso è scaduto o è stato revocato: serve un nuovo collegamento. */
class LoginRequired : Exception("Collega di nuovo Google.")

/** L'app non è ancora configurata, o il client OAuth non è valido. */
class ClientRejected(code: String) : Exception("Google non riconosce i dati del client ($code).")

class HttpFailure(val status: Int, val body: String) : IOException("Errore di Google ($status).")

data class OAuthClient(val id: String, val secret: String)

data class DeviceCode(
    val deviceCode: String,
    val userCode: String,
    val verificationUrl: String,
    val expiresInSeconds: Long,
    val intervalSeconds: Long,
)

data class AccessToken(val value: String, val expiresInSeconds: Long, val refreshToken: String?)

sealed interface PollResult {
    data class Granted(val token: AccessToken) : PollResult
    data object Pending : PollResult
    data object SlowDown : PollResult
    data object Denied : PollResult
    data object Expired : PollResult
}

private fun request(url: String, method: String = "GET", token: String? = null, type: String? = null, body: String? = null): String {
    val connection = URI(url).toURL().openConnection() as HttpURLConnection
    try {
        try {
            connection.requestMethod = method
        } catch (_: ProtocolException) {
            // Android accetta PATCH, la JVM dei test no: Google documenta questa alternativa
            connection.requestMethod = "POST"
            connection.setRequestProperty("X-HTTP-Method-Override", method)
        }
        connection.connectTimeout = 20_000
        connection.readTimeout = 30_000
        connection.useCaches = false
        token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", type)
            connection.outputStream.use { it.write(body.toByteArray()) }
        }
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        val text = stream?.use { it.readBytes().decodeToString() }.orEmpty()
        if (status !in 200..299) throw HttpFailure(status, text)
        return text
    } finally {
        connection.disconnect()
    }
}

private fun form(vararg fields: Pair<String, String>) =
    fields.joinToString("&") { (k, v) -> "$k=${URLEncoder.encode(v, "UTF-8")}" }

private fun parse(text: String): JsonObject =
    runCatching { Json.parseToJsonElement(text).jsonObject }.getOrNull() ?: throw IOException("Risposta di Google non valida.")

private fun HttpFailure.error(): String? =
    runCatching { Json.parseToJsonElement(body).jsonObject.text("error") }.getOrNull()

/** Accesso "TV e dispositivi con input limitato": il codice mostrato qui si conferma dal telefono. */
class GoogleAuth(private val baseUrl: String = "https://oauth2.googleapis.com") {
    private fun post(path: String, vararg fields: Pair<String, String>) =
        parse(request("$baseUrl$path", "POST", type = "application/x-www-form-urlencoded", body = form(*fields)))

    private fun JsonObject.toToken() = AccessToken(
        text("access_token") ?: throw IOException("Risposta di Google non valida."),
        number("expires_in").toLong(),
        text("refresh_token"),
    )

    fun requestDeviceCode(client: OAuthClient): DeviceCode = try {
        val r = post("/device/code", "client_id" to client.id, "scope" to SCOPE)
        DeviceCode(
            r.text("device_code")!!, r.text("user_code")!!,
            r.text("verification_url") ?: r.text("verification_uri") ?: "https://www.google.com/device",
            r.number("expires_in").toLong(),
            r.number("interval").toLong().coerceAtLeast(5),
        )
    } catch (e: HttpFailure) {
        if (e.status in 400..401) throw ClientRejected(e.error() ?: e.status.toString())
        throw e
    }

    fun poll(client: OAuthClient, code: DeviceCode): PollResult = try {
        PollResult.Granted(
            post(
                "/token",
                "client_id" to client.id, "client_secret" to client.secret, "device_code" to code.deviceCode,
                "grant_type" to "urn:ietf:params:oauth:grant-type:device_code",
            ).toToken(),
        )
    } catch (e: HttpFailure) {
        when (val error = e.error()) {
            "authorization_pending" -> PollResult.Pending
            "slow_down" -> PollResult.SlowDown
            "access_denied" -> PollResult.Denied
            "expired_token", "invalid_grant" -> PollResult.Expired
            "invalid_client", "unauthorized_client" -> throw ClientRejected(error)
            else -> throw e
        }
    }

    fun refresh(client: OAuthClient, refreshToken: String): AccessToken = try {
        post(
            "/token",
            "client_id" to client.id, "client_secret" to client.secret,
            "refresh_token" to refreshToken, "grant_type" to "refresh_token",
        ).toToken()
    } catch (e: HttpFailure) {
        when (val error = e.error()) {
            "invalid_grant" -> throw LoginRequired()
            "invalid_client", "unauthorized_client" -> throw ClientRejected(error)
            else -> throw e
        }
    }
}

/** Le stesse chiamate di googleDriveSync.ts, senza la creazione del file. */
class DriveApi(private val baseUrl: String = "https://www.googleapis.com") {
    fun findFile(token: String): String? {
        val q = URLEncoder.encode("name='$SYNC_FILENAME' and trashed=false", "UTF-8")
        val url = "$baseUrl/drive/v3/files?spaces=appDataFolder&q=$q&fields=files(id)&orderBy=createdTime&pageSize=1"
        return parse(request(url, token = token)).objects("files").firstOrNull()?.text("id")
    }

    fun download(token: String, fileId: String): String =
        request("$baseUrl/drive/v3/files/$fileId?alt=media", token = token)

    fun upload(token: String, fileId: String, body: String) {
        request(
            "$baseUrl/upload/drive/v3/files/$fileId?uploadType=media&fields=id", "PATCH", token,
            "application/json; charset=UTF-8", body,
        )
    }
}
