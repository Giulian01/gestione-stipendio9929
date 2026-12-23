package it.gestionestipendio.telefono

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import android.view.View.MeasureSpec
import android.widget.Button
import android.widget.FrameLayout
import android.widget.TextView
import androidx.core.view.isVisible
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.work.ListenableWorker
import androidx.work.testing.TestListenableWorkerBuilder
import androidx.work.testing.WorkManagerTestInitHelper
import it.gestionestipendio.watch.core.ClientRejected
import it.gestionestipendio.watch.core.Curiosita
import it.gestionestipendio.watch.core.DriveApi
import it.gestionestipendio.watch.core.parsePayload
import it.gestionestipendio.watch.core.stateOf
import java.io.File
import java.time.LocalDate
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

class AccessoFinto : Accesso {
    var permessi = ArrayDeque<() -> Permesso>()
    val dimenticati = mutableListOf<String>()
    override suspend fun chiedi(altroAccount: Boolean) = permessi.removeFirst()()
    override fun esito(data: Intent?): Permesso = Permesso.Concesso("t")
    override suspend fun dimentica(token: String) { dimenticati += token }
}

class AppFinta : PhoneApp() {
    val server = MockWebServer()
    override val accesso = AccessoFinto()
    override val drive by lazy { DriveApi(server.url("/").toString().trimEnd('/')) }
}

/** Dati inventati: non inserire qui dati personali reali. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "it-w384dp-h832dp-xxhdpi", application = AppFinta::class)
class WidgetTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()
    private val app = context as AppFinta
    private val manager = AppWidgetManager.getInstance(context)

    @Before fun avvia() = WorkManagerTestInitHelper.initializeTestWorkManager(context)
    @After fun ferma() = app.server.shutdown()

    private fun file(today: LocalDate = LocalDate.now(), schema: Int = 1): String {
        fun spesa(id: Int, nome: String, importo: Double, cat: String) =
            """{"id":"$id","data":"${today.withDayOfMonth(1)}","descrizione":"$nome","importo":$importo,"tipologia":"ORDINARIA","catManuale":"$cat","isInvestimento":false}"""
        return """{"schemaVersion":$schema,"updatedAt":"2030-01-01T00:00:00.000Z","state":{
            "settings":{"saldoInizialePrimoMese":777},"keywordRules":[],
            "months":{"${today.toString().take(7)}":{"bustaPaga":1234,"uscite":[
            ${spesa(1, "Rifornimento", 60.0, "Benzina")},${spesa(2, "Spesa", 84.5, "Alimentari")},${spesa(3, "Netflix", 13.99, "Abbonamenti")}]}}}}"""
    }

    private fun risponde(vararg corpi: String) = corpi.forEach { app.server.enqueue(MockResponse().setBody(it)) }
    private val trovato = """{"files":[{"id":"f"}]}"""
    private fun concedi(vararg token: String) = token.forEach { app.accesso.permessi += { Permesso.Concesso(it) } }
    private fun aggiorna() = runBlocking { app.aggiorna() }
    private fun ora(giorniFa: Long = 0) = System.currentTimeMillis() - giorniFa * 86_400_000

    private fun aggiungiWidget(): Int {
        val id = shadowOf(manager).createWidget(CuriositaWidget::class.java, R.layout.widget_messaggio)
        shadowOf(android.os.Looper.getMainLooper()).idle()
        return id
    }

    /** Robolectric non consegna i broadcast ai receiver del manifest: si controlla il destinatario e lo si chiama. */
    private fun consegna(comando: android.app.PendingIntent) {
        assertTrue(shadowOf(comando).isBroadcast)
        val intent = shadowOf(comando).savedIntent
        val receiver = context.packageManager.getReceiverInfo(intent.component!!, 0).name
        (Class.forName(receiver).getDeclaredConstructor().newInstance() as android.content.BroadcastReceiver).onReceive(context, intent)
        shadowOf(android.os.Looper.getMainLooper()).idle()
    }

    private fun vista(contenuto: Contenuto, forma: Forma, larghezza: Int, altezza: Int): View {
        val parent = FrameLayout(context)
        val view = disegna(context, contenuto, forma).apply(context, parent)
        parent.addView(view, FrameLayout.LayoutParams(-1, -1))
        val density = context.resources.displayMetrics.density
        fun px(dp: Int) = MeasureSpec.makeMeasureSpec((dp * density).toInt(), MeasureSpec.EXACTLY)
        // Due volte: la misura automatica del testo parte dopo la prima disposizione
        repeat(2) {
            parent.measure(px(larghezza), px(altezza))
            parent.layout(0, 0, parent.measuredWidth, parent.measuredHeight)
            shadowOf(android.os.Looper.getMainLooper()).idle()
        }
        return parent
    }

    private fun View.immagine(nome: String) {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        draw(Canvas(bitmap))
        val file = File("build/schermate/$nome.png").apply { parentFile!!.mkdirs() }
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun View.testo(id: Int) = findViewById<TextView>(id).text.toString()

    private fun View.intero(id: Int) {
        val layout = findViewById<TextView>(id).layout
        assertTrue("testo tagliato: ${layout.text}", layout.height <= findViewById<TextView>(id).height && (0 until layout.lineCount).all { layout.getEllipsisCount(it) == 0 })
    }

    private fun curiosita(frase: String, dove: String, battuta: String, icon: String, colore: Int) =
        Curiosita(
            id = "${(256 * 5 + colore).toChar()}", cosa = icon, spesa = "", importo = 1234.56, dove = dove, frase = frase, battuta = battuta, icon = icon,
        )

    @Test
    fun `legge le spese da Drive senza mai scrivere e senza conservare i saldi`() {
        concedi("t")
        risponde(trovato, file())
        aggiorna()
        assertNotNull(app.dati.lettoIl)
        assertNull(app.dati.problema)
        repeat(2) { assertEquals("GET", app.server.takeRequest().method) }
        val salvato = context.filesDir.resolve("spese.json").readText()
        assertTrue("777" !in salvato && "1234" !in salvato)
        assertTrue(contenuto(context, app.dati, LocalDate.now()) is Contenuto.DelGiorno)
    }

    @Test
    fun `un accesso scaduto nella memoria del telefono si rinnova da solo`() {
        concedi("vecchio", "nuovo")
        app.server.enqueue(MockResponse().setResponseCode(401))
        risponde(trovato, file())
        aggiorna()
        assertEquals(listOf("vecchio"), app.accesso.dimenticati)
        assertNotNull(app.dati.lettoIl)
    }

    @Test
    fun `senza rete resta la curiosita e si riprova piu tardi`() {
        app.dati.salva(stato(), ora())
        app.accesso.permessi += { throw java.io.IOException() }
        val esito = runBlocking { TestListenableWorkerBuilder<AggiornaWorker>(context).build().doWork() }
        assertEquals(ListenableWorker.Result.retry(), esito)
        assertNull((contenuto(context, app.dati, LocalDate.now()) as Contenuto.DelGiorno).avviso)
    }

    private fun stato(today: LocalDate = LocalDate.now()) =
        stateOf(parsePayload(file(today)))

    @Test
    fun `dopo tre giorni senza letture lo dice, e se l'accesso e scaduto porta a rinnovarlo`() {
        app.dati.salva(stato(), ora(giorniFa = 4))
        val vecchi = contenuto(context, app.dati, LocalDate.now()) as Contenuto.DelGiorno
        assertTrue(vecchi.avviso!!.startsWith("Spese ferme al "))
        app.dati.problema = Problema.ACCESSO
        val scaduto = contenuto(context, app.dati, LocalDate.now()) as Contenuto.DelGiorno
        assertEquals("Accesso scaduto, tocca qui", scaduto.avviso)
    }

    @Test
    fun `ogni problema ha il suo messaggio`() {
        concedi("t")
        risponde("""{"files":[]}""")
        aggiorna()
        assertEquals(Problema.FILE_ASSENTE, app.dati.problema)
        concedi("t")
        risponde(trovato, file(schema = 2))
        aggiorna()
        assertEquals(Problema.FILE_NON_VALIDO, app.dati.problema)
        app.accesso.permessi += { throw ClientRejected("10") }
        aggiorna()
        assertEquals(Problema.CLIENT, app.dati.problema)
        concedi("t")
        risponde(trovato, file())
        aggiorna()
        assertNull(app.dati.problema)
    }

    @Test
    fun `il widget cambia a mezzanotte senza rete`() {
        app.dati.salva(stato(), ora())
        val id = aggiungiWidget()
        val oggi = contenuto(context, app.dati, LocalDate.now()) as Contenuto.DelGiorno
        val domani = contenuto(context, app.dati, LocalDate.now().plusDays(1)) as Contenuto.DelGiorno
        assertTrue(oggi.curiosita != domani.curiosita)
        assertEquals(oggi.curiosita.frase, shadowOf(manager).getViewFor(id).testo(R.id.frase))
        val sveglie = shadowOf(context.getSystemService(android.app.AlarmManager::class.java)).scheduledAlarms
        val attesa = LocalDate.now().plusDays(1).atStartOfDay(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
        assertEquals(listOf(attesa), sveglie.map { it.triggerAtMs })
        // Come se fosse passato un giorno: sul widget resta la curiosità di ieri finché non scatta la sveglia
        app.dati.salta(LocalDate.now())
        val nuova = contenuto(context, app.dati, LocalDate.now()) as Contenuto.DelGiorno
        consegna(sveglie.single().operation!!)
        shadowOf(android.os.Looper.getMainLooper()).idle()
        assertEquals(nuova.curiosita.frase, shadowOf(manager).getViewFor(id).testo(R.id.frase))
    }

    @Test
    fun `il tasto mostra un'altra curiosita solo per oggi`() {
        app.dati.salva(stato(), ora())
        val id = aggiungiWidget()
        val oggi = LocalDate.now()
        val domani = contenuto(context, app.dati, oggi.plusDays(1))
        val viste = mutableListOf(shadowOf(manager).getViewFor(id).testo(R.id.frase))
        repeat(2) {
            assertTrue(shadowOf(manager).getViewFor(id).findViewById<View>(R.id.altra).hasOnClickListeners())
            assertTrue(shadowOf(manager).getViewFor(id).findViewById<View>(R.id.altra).hasOnClickListeners())
            consegna(CuriositaWidget.comando(context, CuriositaWidget.ALTRA))
            shadowOf(android.os.Looper.getMainLooper()).idle()
            viste += shadowOf(manager).getViewFor(id).testo(R.id.frase)
        }
        assertEquals(3, viste.toSet().size)
        assertEquals(2, app.dati.saltate(oggi))
        assertEquals(domani, contenuto(context, app.dati, oggi.plusDays(1)))
    }

    @Test
    fun `il tocco apre la PWA installata, altrimenti il browser`() {
        val packages = shadowOf(context.packageManager)
        fun gestore(pacchetto: String, url: String) = packages.addResolveInfoForIntent(
            Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE),
            ResolveInfo().apply { activityInfo = ActivityInfo().apply { packageName = pacchetto; name = "A" } },
        )
        val pwa = "https://gestione-stipendio9929.vercel.app/"
        gestore("browser", pwa)
        gestore("browser", "https://example.com/")
        assertNull(intentPwa(context).`package`)
        gestore("org.chromium.webapk.prova", pwa)
        assertEquals("org.chromium.webapk.prova", intentPwa(context).`package`)
    }

    @Test
    fun `le frasi piu lunghe stanno in ogni forma`() {
        val lunga = curiosita(
            "Con altri undici mesi uguali ci compri una forma intera di parmigiano.",
            "in Abbonamenti a novembre", "Quasi quaranta chili, grattugia esclusa.", "formaggio", 3,
        )
        val casi = listOf(Triple(Forma.LARGO, 280, 140), Triple(Forma.LARGO, 340, 170), Triple(Forma.QUADRATO, 150, 150), Triple(Forma.STRISCIA, 300, 70), Triple(Forma.STRISCIA, 270, 130))
        for ((forma, w, h) in casi) {
            val view = vista(Contenuto.DelGiorno(lunga, null), forma, w, h)
            view.immagine("lunga-$forma-$w")
            view.intero(R.id.frase)
        }
    }

    /** Le immagini servono solo a chi controlla la grafica: finiscono in build/schermate. */
    private fun immagini(tema: String) {
        val casi = listOf(
            curiosita("Ci compravi due galline.", "in Benzina a marzo", "E da lì in poi uova gratis.", "gallina", 0),
            curiosita("Ci compravi 23 papere di gomma.", "in Abbonamenti a marzo", "Nella vasca non resta posto per te.", "papera", 2),
            curiosita("Con altri nove mesi uguali ci compri un cavallo.", "in Alimentari a marzo", "Il fieno è a parte.", "cavallo", 1),
        )
        casi.forEachIndexed { i, c ->
            for ((forma, w, h) in listOf(Triple(Forma.LARGO, 340, 160), Triple(Forma.QUADRATO, 164, 164), Triple(Forma.STRISCIA, 340, 76))) {
                vista(Contenuto.DelGiorno(c.copy(importo = 29.0 + i * 31), null), forma, w, h).immagine("$tema-$i-$forma")
            }
        }
        vista(Contenuto.DelGiorno(casi[0], "Accesso scaduto, tocca qui"), Forma.LARGO, 340, 160).immagine("$tema-avviso")
        vista(Contenuto.Messaggio(R.string.collega_titolo, R.string.collega_testo), Forma.LARGO, 340, 160).immagine("$tema-messaggio")
        schermata("$tema-app-collega")
        app.dati.problema = Problema.CLIENT
        schermata("$tema-app-client")
        app.dati.salva(stato(), ora())
        schermata("$tema-app-pronta")
    }

    private fun schermata(nome: String) = ActivityScenario.launch(MainActivity::class.java).use { scenario ->
        scenario.onActivity { it.window.decorView.immagine("$nome") }
    }

    @Test fun `immagini in tema chiaro`() = immagini("chiaro")

    @Test
    @Config(qualifiers = "+night")
    fun `immagini in tema scuro`() = immagini("scuro")

    @Test
    fun `dal collegamento al widget`() {
        concedi("t")
        risponde(trovato, file())
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { it.findViewById<Button>(R.id.collega).performClick() }
            val fine = System.currentTimeMillis() + 10_000
            while (app.dati.lettoIl == null && System.currentTimeMillis() < fine) Thread.sleep(20)
            Thread.sleep(200)
            shadowOf(android.os.Looper.getMainLooper()).idle()
            scenario.onActivity {
                assertTrue(it.findViewById<View>(R.id.anteprima).isVisible)
                assertTrue(!it.findViewById<View>(R.id.collega).isVisible)
                it.findViewById<Button>(R.id.scollega).performClick()
                assertNull(it.app.dati.lettoIl)
                assertTrue(it.findViewById<View>(R.id.collega).isVisible)
            }
        }
    }
}
