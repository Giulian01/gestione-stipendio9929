package it.gestionestipendio.watch

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.wear.compose.material3.AppScaffold
import com.github.takahirom.roborazzi.captureRoboImage
import it.gestionestipendio.watch.core.DeviceCode
import it.gestionestipendio.watch.core.Snapshot
import it.gestionestipendio.watch.core.parseState
import java.time.LocalDate
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Dati inventati: non inserire qui dati personali reali. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w227dp-h227dp-small-notlong-round-watch-xhdpi", application = android.app.Application::class)
class AppTest {
    @get:Rule val rule = createAndroidComposeRule<androidx.activity.ComponentActivity>()

    private val today = LocalDate.of(2030, 12, 21)

    private fun snapshot(salary: String? = """{"data":"2030-12-24","monthKey":"2031-01"}""", waiting: Int = 0): Snapshot {
        fun expense(id: Int, day: Int, name: String, amount: Double) =
            """{"id":"$id","data":"2030-12-$day","descrizione":"$name","importo":$amount,"tipologia":"ORDINARIA","catManuale":null,"isInvestimento":false}"""
        val json = """{"settings":{"saldoInizialePrimoMese":100,"mostraLiquiditaNetta":false${salary?.let { ""","stipendioAtteso":$it""" }.orEmpty()}},
            "categories":[{"nome":"Cibo"},{"nome":"Svago"}],"keywordRules":[{"keyword":"caff","categoria":"Cibo"}],
            "months":{"2030-12":{"bustaPaga":1400,"paghetta":0,"altreEntrate":[],"uscite":[
            ${expense(1, 10, "Caffè", 1.2)},${expense(2, 11, "Caffè", 1.2)},${expense(3, 12, "Caffè", 1.2)},${expense(4, 20, "Supermercato", 54.4)}]}},
            "recurring":[],"debts":[]}"""
        return Snapshot(parseState(Json.parseToJsonElement(json).jsonObject), 1_923_000_000_000, waiting)
    }

    private fun ui(change: UiState.() -> UiState = { this }) =
        UiState(ready = true, configured = true, loggedIn = true, snapshot = snapshot(), today = today).change()

    private fun show(content: @androidx.compose.runtime.Composable () -> Unit) =
        rule.setContent { WatchTheme { AppScaffold { content() } } }

    /** Le immagini servono solo a chi controlla la grafica: finiscono in build/schermate. */
    private fun picture(name: String) = rule.onRoot().captureRoboImage("build/schermate/$name.png")

    @Test
    fun `la prima schermata mostra quanto si puo spendere`() {
        show { HomeScreen(ui { copy(snapshot = snapshot(waiting = 1)) }, {}, {}, {}) }
        // (100 + 1400 - 58) / 3 giorni
        rule.onNodeWithText(formatEuro(1442.0 / 3)).assertIsDisplayed()
        rule.onNodeWithText("Per 3 giorni").assertIsDisplayed()
        picture("home")
    }

    @Test
    fun `senza data dello stipendio mostra il saldo e dice dove impostarla`() {
        show { HomeScreen(ui { copy(snapshot = snapshot(salary = null)) }, {}, {}, {}) }
        rule.onNodeWithText(formatEuro(1442.0)).assertIsDisplayed()
        picture("home-senza-data")
    }

    @Test
    fun `il codice di Google e leggibile per intero`() {
        val code = DeviceCode("d", "GQVQ-JKEC", "https://www.google.com/device", 1800, 5)
        show { LoginScreen(ui { copy(loggedIn = false, snapshot = null, login = Login.Waiting(code)) }, {}, {}) }
        rule.onNodeWithText("GQVQ-JKEC").assertIsDisplayed()
        rule.onNodeWithText("google.com/device").assertIsDisplayed()
        picture("codice")
    }

    @Test
    fun `il tastierino accetta centesimi e corregge gli errori`() {
        var amount = 0.0
        show { AmountScreen(Draft("Caffè")) { amount = it } }
        rule.onNodeWithText("OK").assertIsNotEnabled()
        for (key in listOf("1", "2", ",", "5", "7", "9")) rule.onNodeWithText(key).performClick()
        rule.onNodeWithText("12,57 €").assertIsDisplayed()
        rule.onNodeWithContentDescription("Cancella").performClick()
        rule.onNodeWithText("OK").assertIsEnabled()
        picture("importo")
        rule.onNodeWithText("OK").performClick()
        assertEquals(12.5, amount, 0.0)
    }

    @Test
    fun `la conferma propone la categoria riconosciuta`() {
        var saved = false
        show { ConfirmScreen(ui { copy(draft = Draft("Caffè", 1.2)) }, {}, {}, {}, { saved = true }) }
        rule.onNodeWithContentDescription("Cambia categoria: Cibo").assertIsDisplayed()
        rule.onNodeWithText("Salva").assertIsDisplayed()
        picture("conferma")
        rule.onNodeWithText("Salva").performClick()
        assertEquals(true, saved)
    }

    @Test
    fun `aggiungi elenca le spese frequenti`() {
        show { AddScreen(ui(), {}, {}, {}) }
        rule.onNodeWithText("Detta", useUnmergedTree = true).assertIsDisplayed()
        picture("aggiungi")
    }

    @Test
    fun `sul quadrante l'importo e arrotondato per difetto`() {
        assertEquals("€25", formatShortEuro(25.99))
        assertEquals("€0", formatShortEuro(0.0))
    }
}
