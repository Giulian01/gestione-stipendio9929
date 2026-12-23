package it.gestionestipendio.watch.core

import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import java.net.InetSocketAddress
import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Un Google finto: accesso con codice e un solo file su Drive. */
class WatchRepositoryTest {
    private val valid = """{"schemaVersion":1,"updatedAt":"x","revision":"r1","history":[],"state":{"settings":{"saldoInizialePrimoMese":100},
        "categories":[],"keywordRules":[],"recurring":[],"debts":[],
        "months":{"2030-11":{"bustaPaga":1000.10,"uscite":[{"id":"a","descrizione":"Bar","importo":12.30,"tipologia":"ORDINARIA"}]}}}}"""
    private var file: String? = valid
    private val tokenReplies = ArrayDeque<Pair<Int, String>>()
    private val requests = mutableListOf<String>()
    private var validToken = "t1"

    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply {
        createContext("/") { exchange -> exchange.handle() }
        start()
    }

    private fun HttpExchange.reply(status: Int, body: String) {
        val bytes = body.toByteArray()
        sendResponseHeaders(status, if (bytes.isEmpty()) -1 else bytes.size.toLong())
        responseBody.use { it.write(bytes) }
    }

    private fun HttpExchange.handle() {
        val body = requestBody.readBytes().decodeToString()
        requests += "$requestMethod ${requestURI.path} $body"
        val path = requestURI.path
        if (path == "/device/code") {
            return reply(200, """{"device_code":"dc","user_code":"ABCD-EFGH","verification_url":"https://www.google.com/device","expires_in":1800,"interval":5}""")
        }
        if (path == "/token") return tokenReplies.removeFirst().let { reply(it.first, it.second) }
        if (requestHeaders.getFirst("Authorization") != "Bearer $validToken") return reply(401, "{}")
        when {
            path == "/drive/v3/files" -> reply(200, if (file == null) """{"files":[]}""" else """{"files":[{"id":"f1"}]}""")
            else -> reply(200, file!!)
        }
    }

    @AfterTest fun stop() = server.stop(0)

    private val url = "http://127.0.0.1:${server.address.port}"
    private val dir = Files.createTempDirectory("orologio").toFile()
    private var now = 1_922_000_000_000
    private fun repository() = WatchRepository(dir, GoogleAuth(url), DriveApi(url)) { now }
    private fun granted(token: String = "t1") = 200 to """{"access_token":"$token","expires_in":3599,"refresh_token":"r"}"""

    private fun connected(): WatchRepository = repository().apply {
        client = OAuthClient("id", "se&gr=eto")
        tokenReplies += granted()
        assertIs<PollResult.Granted>(pollLogin(startLogin()))
    }

    @Test
    fun `collega l'account con il codice e resta collegato dopo un riavvio`() {
        val repo = repository()
        assertFailsWith<ClientRejected> { repo.startLogin() }
        repo.client = OAuthClient("id", "se&gr=eto")
        val code = repo.startLogin()
        assertEquals("ABCD-EFGH", code.userCode)
        tokenReplies += 428 to """{"error":"authorization_pending"}"""
        tokenReplies += 403 to """{"error":"slow_down"}"""
        tokenReplies += 403 to """{"error":"access_denied"}"""
        tokenReplies += 401 to """{"error":"invalid_client"}"""
        assertEquals(PollResult.Pending, repo.pollLogin(code))
        assertEquals(PollResult.SlowDown, repo.pollLogin(code))
        assertEquals(PollResult.Denied, repo.pollLogin(code))
        assertFailsWith<ClientRejected> { repo.pollLogin(code) }
        assertFalse(repo.loggedIn)
        tokenReplies += granted()
        repo.pollLogin(code)
        assertTrue(requests.last().contains("client_secret=se%26gr%3Deto"))
        assertTrue(repository().loggedIn)
    }

    @Test
    fun `rinnova l'accesso da solo e lo richiede solo se Google lo ha revocato`() {
        val repo = connected()
        validToken = "t2"
        tokenReplies += granted("t2")
        repo.sync()
        assertNotNull(repo.snapshot())
        now += 7_200_000
        tokenReplies += 400 to """{"error":"invalid_grant"}"""
        assertFailsWith<LoginRequired> { repo.sync() }
        assertFalse(repo.loggedIn)
        assertNotNull(repo.snapshot())
    }

    @Test
    fun `legge i dati e non scrive mai su Drive`() {
        val repo = connected()
        assertNull(repo.snapshot())
        repo.sync()
        assertEquals(1000.10 + 100 - 12.30, computeTimeline(repo.snapshot()!!.state).last().saldoFinale, 1e-9)
        assertEquals(now, repository().snapshot()!!.syncedAtMillis)
        assertTrue(requests.filter { "/drive/" in it }.all { it.startsWith("GET") })
    }

    @Test
    fun `se il file manca, e rovinato o e di una versione futura restano i dati di prima`() {
        val repo = connected()
        repo.sync()
        file = null
        assertFailsWith<SyncFileMissing> { repo.sync() }
        for (bad in listOf("", "[]", "{}", """{"schemaVersion":1,"state":{"months":{}}}""")) {
            file = bad
            assertFailsWith<InvalidSyncFile> { repo.sync() }
        }
        file = valid.replace("\"schemaVersion\":1", "\"schemaVersion\":2")
        assertFailsWith<UnsupportedSyncFile> { repo.sync() }
        assertEquals(1, repo.snapshot()!!.state.months.size)
    }
}
