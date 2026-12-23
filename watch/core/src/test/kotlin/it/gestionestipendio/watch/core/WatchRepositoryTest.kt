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
    private fun granted(token: String = "t1") = 200 to """{"access_token":"$token","expires_in":3599}"""

    private fun connected(): WatchRepository = repository().apply {
        connect(OAuthClient("id", "se&gr=eto"), "1//r-_")
        tokenReplies += granted()
    }

    @Test
    fun `l'accesso arrivato dal computer resta dopo un riavvio`() {
        assertFalse(repository().loggedIn)
        assertFailsWith<LoginRequired> { repository().sync() }
        connected()
        val restarted = repository()
        assertTrue(restarted.loggedIn)
        restarted.sync()
        assertTrue(requests.first { "/token" in it }.contains("client_secret=se%26gr%3Deto&refresh_token=1%2F%2Fr-_"))
    }

    @Test
    fun `un client sbagliato si riconosce e l'accesso resta`() {
        val repo = repository().apply { connect(OAuthClient("id", "x"), "r") }
        tokenReplies += 401 to """{"error":"invalid_client"}"""
        assertFailsWith<ClientRejected> { repo.sync() }
        assertTrue(repo.loggedIn)
    }

    @Test
    fun `rinnova l'accesso da solo e lo richiede solo se Google lo ha revocato`() {
        val repo = connected()
        repo.sync()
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
