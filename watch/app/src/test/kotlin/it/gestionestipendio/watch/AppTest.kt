package it.gestionestipendio.watch

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.wear.compose.material3.AppScaffold
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.LocalDate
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

    private fun ui(change: UiState.() -> UiState = { this }) =
        UiState(ready = true, loggedIn = true, snapshot = sampleSnapshot(), today = SAMPLE_DAY).change()

    private fun show(content: @androidx.compose.runtime.Composable () -> Unit) =
        rule.setContent { WatchTheme { AppScaffold { content() } } }

    /** Le immagini servono solo a chi controlla la grafica: finiscono in build/schermate. */
    private fun picture(name: String) = rule.onRoot().captureRoboImage("build/schermate/$name.png")

    private fun scrollTo(text: String) = rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(text))

    @Test
    fun `scorrendo si leggono tutte le informazioni generali`() {
        var others = 0
        show { HomeScreen(ui(), {}, { others++ }) }
        rule.onNodeWithText("342,00\u00a0€").assertIsDisplayed()
        rule.onNodeWithText("spesi a dicembre").assertIsDisplayed()
        picture("home-1")
        // (100 + 1400 - 342) / 3 giorni
        scrollTo("386,00\u00a0€")
        picture("home-2")
        scrollTo("allo stipendio")
        scrollTo("Sul conto")
        rule.onNodeWithText("1.158,00\u00a0€").assertIsDisplayed()
        picture("home-3")
        rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasContentDescription("Un'altra curiosità"))
        rule.onNodeWithContentDescription("Un'altra curiosità").performClick()
        assertEquals(1, others)
        picture("home-4")
        scrollTo("Aggiorna")
        picture("home-5")
    }

    @Test
    fun `senza data dello stipendio mostra il conto e dice dove impostarla`() {
        show { HomeScreen(ui { copy(snapshot = sampleSnapshot(salary = null)) }, {}, {}) }
        scrollTo("Sul conto")
        rule.onNodeWithText("Scegli la data dello stipendio dal telefono").assertIsDisplayed()
        picture("home-senza-data")
    }

    @Test
    fun `senza accesso dice cosa fare dal computer`() {
        show { ConnectScreen() }
        rule.onNodeWithText("2-collega-google.bat", substring = true).assertIsDisplayed()
        picture("collega")
    }

    @Test
    fun `con l'accesso scaduto le cifre restano e si legge come ricollegarsi`() {
        show { HomeScreen(ui { copy(loggedIn = false) }, {}, {}) }
        rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("scaduto", substring = true))
        picture("accesso-scaduto")
    }

    @Test
    fun `sul quadrante l'importo e arrotondato per difetto`() {
        assertEquals("€25", formatShortEuro(25.99))
        assertEquals("€0", formatShortEuro(0.0))
    }

    @Test
    fun `le parole seguono la situazione dello stipendio`() {
        fun summary(day: String, start: Int = 100, today: LocalDate = SAMPLE_DAY) =
            Summary(sampleSnapshot("""{"data":"$day","monthKey":"2031-01"}""", start), today)
        assertEquals("giorno allo stipendio", summary("2030-12-22").payday!!.label)
        assertEquals("Oggi", summary("2030-12-21").payday!!.big)
        assertEquals("Puoi spendere ancora", summary("2030-12-21").headline.title)
        val late = summary("2030-12-19").payday!!
        assertEquals("2 giorni di ritardo, Previsto giovedì 19\u00a0dicembre", "${late.big} ${late.label}, ${late.date}")
        // 100 euro in meno di quelli che servono
        assertEquals(Headline("Mancano", 100.0, "per arrivare allo stipendio", missing = true), summary("2030-12-24", -1158).headline)
        assertEquals(null, summary("2030-12-24").staleNote)
        assertEquals("Dati fermi al 21\u00a0dicembre", summary("2030-12-30", today = SAMPLE_DAY.plusDays(3)).staleNote)
    }

    @Test
    fun `gli spicchi riempiono il cerchio e anche i piccoli si vedono`() {
        val arcs = ringArcs(listOf(Slice("a", 990.0, "#000000"), Slice("b", 9.0, "#000000"), Slice("c", 1.0, "#000000")), gap = 10f)
        assertEquals(360f, arcs.last().start + arcs.last().sweep + 5f, 0.01f)
        assertEquals(true, arcs.all { it.sweep > 1f } && arcs[0].sweep > 300f)
        assertEquals(listOf(Arc(0f, 360f, "#000000")), ringArcs(listOf(Slice("a", 1.0, "#000000")), gap = 10f))
    }
}
