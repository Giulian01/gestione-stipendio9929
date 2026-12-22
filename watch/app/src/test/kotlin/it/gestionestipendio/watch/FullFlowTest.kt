package it.gestionestipendio.watch

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.wear.protolayout.DeviceParametersBuilders.DeviceParameters
import androidx.wear.protolayout.DeviceParametersBuilders.SCREEN_SHAPE_ROUND
import androidx.wear.protolayout.material3.materialScope
import androidx.wear.watchface.complications.data.ComplicationType
import it.gestionestipendio.watch.core.DriveApi
import it.gestionestipendio.watch.core.GoogleAuth
import it.gestionestipendio.watch.core.WatchRepository
import java.nio.file.Files
import java.time.LocalDate
import java.util.concurrent.TimeUnit
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper

/** L'app vera contro un Google finto: collegamento, dati, nuova spesa. Dati inventati. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w227dp-h227dp-small-notlong-round-watch-xhdpi", application = FullFlowTest.TestApp::class)
class FullFlowTest {
    class TestApp : WatchApp() {
        override fun onCreate() {
            androidx.work.testing.WorkManagerTestInitHelper.initializeTestWorkManager(this)
            super.onCreate()
        }

        override fun createRepository() = WatchRepository(Files.createTempDirectory("dati").toFile(), GoogleAuth(url), DriveApi(url))
    }

    companion object {
        private var url = ""
    }

    private val monthKey = LocalDate.now().toString().take(7)
    @Volatile private var file = """{"schemaVersion":1,"updatedAt":"x","revision":"r1","history":[],"state":{"version":1,
        "settings":{"saldoInizialePrimoMese":100,"stipendioAtteso":{"data":"${LocalDate.now().plusDays(10)}","monthKey":"${LocalDate.now().plusMonths(1).toString().take(7)}"}},
        "categories":[{"nome":"Cibo"}],"keywordRules":[],"recurring":[],"debts":[],
        "months":{"$monthKey":{"bustaPaga":900,"paghetta":0,"altreEntrate":[],"uscite":[]}}}}"""

    private val server = MockWebServer().apply {
        dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = request.requestUrl!!.encodedPath
                val body = request.body.readUtf8()
                return MockResponse().setBody(
                    when {
                        path == "/device/code" -> """{"device_code":"d","user_code":"GQVQ-JKEC","verification_url":"https://www.google.com/device","expires_in":1800,"interval":5}"""
                        path == "/token" -> """{"access_token":"t","expires_in":3599,"refresh_token":"r"}"""
                        path == "/drive/v3/files" -> """{"files":[{"id":"f"}]}"""
                        path.startsWith("/upload") -> "{}".also { file = body }
                        else -> file
                    },
                )
            }
        }
        start()
        url = "http://127.0.0.1:$port"
    }

    @get:Rule val rule = createEmptyComposeRule()

    @After fun stop() = server.shutdown()

    private fun waitFor(text: String) =
        rule.waitUntil(20_000) {
            ShadowLooper.idleMainLooper(500, TimeUnit.MILLISECONDS)
            rule.onAllNodesWithText(text).fetchSemanticsNodes().isNotEmpty()
        }

    @Test
    fun `dal codice di Google alla spesa salvata su Drive`() {
        val app = ApplicationProvider.getApplicationContext<TestApp>()
        val replies = mutableListOf<String?>()
        app.registerReceiver(ClientReceiver(), IntentFilter("configura"), Context.RECEIVER_NOT_EXPORTED)
        app.sendOrderedBroadcast(
            Intent("configura").setPackage(app.packageName)
                .putExtra("id", "123.apps.googleusercontent.com").putExtra("secret", "segreto"),
            null,
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) { replies += resultData }
            },
            null, 0, null, null,
        )
        ShadowLooper.idleMainLooper()
        assertEquals(listOf("CONFIGURATO"), replies)
        ActivityScenario.launch(MainActivity::class.java).use {
            waitFor("Collega")
            rule.onNodeWithText("Collega").performClick()
            waitFor("GQVQ-JKEC")
            waitFor(formatEuro(100.0))
            rule.onNodeWithText("Per 10 giorni").assertIsDisplayed()

            rule.onNodeWithText("Aggiungi spesa").performClick()
            waitFor("Scrivi l'importo")
            rule.onNodeWithText("Scrivi l'importo").performClick()
            waitFor("OK")
            for (key in listOf("5", "0")) rule.onNodeWithText(key).performClick()
            rule.onNodeWithText("OK").performClick()
            waitFor("Salva")
            rule.onNodeWithText("Salva").performClick()
            waitFor(formatEuro(95.0))
        }
        app.repository.sync()
        assertTrue(file, file.contains("\"importo\":50") && file.contains("\"history\":[\"r1\"]"))
        assertEquals(0, app.repository.snapshot()!!.waiting)

        val summary = Summary(app.repository.snapshot()!!, LocalDate.now())
        val device = DeviceParameters.Builder().setScreenWidthDp(227).setScreenHeightDp(227)
            .setScreenDensity(2f).setScreenShape(SCREEN_SHAPE_ROUND).build()
        for (data in listOf(summary, null)) assertNotNull(materialScope(app, device) { budgetLayout(data, app.packageName) })
        val complication = Robolectric.buildService(BudgetComplicationService::class.java).get()
        assertNotNull(complication.getPreviewData(ComplicationType.SHORT_TEXT))
        assertNotNull(complication.getPreviewData(ComplicationType.LONG_TEXT))
    }
}
