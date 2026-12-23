package it.gestionestipendio.watch

import android.app.Activity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import androidx.wear.protolayout.LayoutElementBuilders.Layout
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.StateBuilders
import androidx.wear.protolayout.expression.DynamicDataBuilders.DynamicDataValue
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.renderer.TileRenderer
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.LocalDate
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper

/** I riquadri disegnati con la libreria che usa anche l'orologio. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w227dp-h227dp-small-notlong-round-watch-xhdpi", application = android.app.Application::class)
class TileTest {
    private val clicks = mutableListOf<StateBuilders.State>()

    private fun views(view: View): List<View> =
        listOf(view) + ((view as? ViewGroup)?.let { g -> (0 until g.childCount).flatMap { views(g.getChildAt(it)) } }.orEmpty())

    private fun draw(name: String, summary: Summary?, content: (Summary, LocalDate) -> LayoutElement): List<View> {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val frame = FrameLayout(activity).apply { setBackgroundColor(android.graphics.Color.BLACK) }
        activity.setContentView(frame)
        val direct = Executor { it.run() }
        val layout = Layout.fromLayoutElement(tileLayout(summary, SAMPLE_DAY, activity.packageName, content))
        val future = TileRenderer(activity, direct) { clicks += it }.inflateAsync(layout, tileResources(), frame)
        repeat(50) { if (!future.isDone) ShadowLooper.idleMainLooper(20, TimeUnit.MILLISECONDS) }
        future.get(1, TimeUnit.SECONDS)
        ShadowLooper.idleMainLooper()
        frame.captureRoboImage("build/schermate/riquadro-$name.png")
        return views(frame)
    }

    private fun List<View>.texts() = filterIsInstance<TextView>().map { it.text.toString() }
    private val sample = Summary(sampleSnapshot(), SAMPLE_DAY)
    private fun salary(day: String) = Summary(sampleSnapshot("""{"data":"$day","monthKey":"2031-01"}"""), SAMPLE_DAY)

    @Test
    fun `riepilogo, spese e stipendio`() {
        val summary = draw("riepilogo", sample) { s, _ -> summaryContent(s) }.texts()
        assertTrue("$summary", summary.containsAll(listOf("386,00\u00a0€", "342,00\u00a0€", "1.158,00\u00a0€")))
        val spending = draw("spese", sample) { s, _ -> spendingContent(s) }.texts()
        assertTrue("$spending", spending.containsAll(listOf("342,00\u00a0€", "spesi a dicembre", "Cibo 128,00\u00a0€")))
        val payday = draw("stipendio", sample) { s, _ -> salaryContent(s) }.texts()
        assertEquals(listOf("3", "giorni allo stipendio", "martedì 24\u00a0dicembre"), payday)
    }

    @Test
    fun `situazioni particolari`() {
        draw("stipendio-ritardo", salary("2030-12-16")) { s, _ -> salaryContent(s) }
        draw("stipendio-oggi", salary("2030-12-21")) { s, _ -> salaryContent(s) }
        draw("stipendio-senza-data", Summary(sampleSnapshot(null), SAMPLE_DAY)) { s, _ -> salaryContent(s) }
        draw("riepilogo-senza-data", Summary(sampleSnapshot(null), SAMPLE_DAY)) { s, _ -> summaryContent(s) }
        draw("riepilogo-mancano", Summary(sampleSnapshot(start = -1158), SAMPLE_DAY)) { s, _ -> summaryContent(s) }
        val empty = Summary(sampleSnapshot(), SAMPLE_DAY.plusMonths(3))
        draw("spese-vuoto", empty) { s, _ -> spendingContent(s) }
        draw("curiosita-vuoto", empty, ::curiosityContent)
        assertEquals(listOf("Apri l'app", "per collegare Google"), draw("da-collegare", null, ::curiosityContent).texts())
    }

    @Test
    fun `cifre lunghe e caratteri grandi restano nello schermo`() {
        RuntimeEnvironment.setFontScale(1.24f)
        val big = Summary(sampleSnapshot(start = 45_678, category = "Abbigliamento e accessori", amount = 12_345), SAMPLE_DAY)
        draw("grande-riepilogo", big) { s, _ -> summaryContent(s) }
        draw("grande-spese", big) { s, _ -> spendingContent(s) }
        draw("grande-stipendio", big) { s, _ -> salaryContent(s) }
        draw("grande-curiosita", big, ::curiosityContent)
    }

    @Test
    fun `il tasto della curiosita ne chiede un'altra`() {
        val shown = draw("curiosita", sample, ::curiosityContent)
        assertTrue(shown.texts().contains(sample.curiosity!!.frase))
        shown.first { it.contentDescription == "Un'altra curiosità" }.performClick()
        ShadowLooper.idleMainLooper()
        assertEquals("$SAMPLE_DAY/1", clicks.single().keyToValueMapping[SKIPPED]!!.stringValue)
        draw("curiosita-altra", Summary(sampleSnapshot(), SAMPLE_DAY, 1), ::curiosityContent)
    }

    @Test
    fun `il tocco ripetuto non salta due curiosita`() {
        val tile = Robolectric.buildService(CuriosityTile::class.java).get()
        val skipped = SkippedCuriosities(tile)
        fun tap(value: String) = tile.beforeDrawing(
            RequestBuilders.TileRequest.Builder().setCurrentState(
                StateBuilders.State.Builder().addKeyToValueMapping(SKIPPED, DynamicDataValue.fromString(value)).build(),
            ).build(),
            SAMPLE_DAY,
        )
        repeat(2) { tap("$SAMPLE_DAY/1") }
        assertEquals(1, skipped.on(SAMPLE_DAY))
        tap("2030-12-20/5")
        assertEquals(1, skipped.on(SAMPLE_DAY))
        assertEquals(0, skipped.on(SAMPLE_DAY.plusDays(1)))
    }
}
