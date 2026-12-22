package it.gestionestipendio.telefono

import android.appwidget.AppWidgetManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts.StartIntentSenderForResult
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.lifecycle.lifecycleScope
import it.gestionestipendio.watch.core.ClientRejected
import java.io.IOException
import java.security.MessageDigest
import java.text.DateFormat
import java.time.LocalDate
import java.util.Date
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** Collega Google Drive, mostra l'anteprima e aggiunge il widget. */
class MainActivity : ComponentActivity() {
    private val finestraGoogle = registerForActivityResult(StartIntentSenderForResult()) { result ->
        esegui { app.aggiorna(app.accesso.esito(result.data)) }
    }
    private var lavoro: Job? = null

    /** Errore di questo momento; quelli che restano stanno in [Dati.problema]. */
    private var errore: Int? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.contenuto)) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val margin = resources.getDimensionPixelSize(R.dimen.margine)
            view.setPadding(margin + bars.left, margin + bars.top, margin + bars.right, margin + bars.bottom)
            insets
        }
        findViewById<Button>(R.id.collega).setOnClickListener { collega() }
        findViewById<Button>(R.id.aggiungi).setOnClickListener { aggiungiWidget() }
        findViewById<Button>(R.id.aggiorna).setOnClickListener { collega() }
        findViewById<Button>(R.id.altro_account).setOnClickListener { collega(altroAccount = true) }
        findViewById<Button>(R.id.scollega).setOnClickListener {
            // Il permesso su Google resta: è lo stesso della PWA, e revocarlo scollegherebbe anche quella
            app.dati.cancella()
            CuriositaWidget.ridisegna(this)
            mostra()
        }
        findViewById<Button>(R.id.copia_pacchetto).setOnClickListener { copia(packageName) }
        findViewById<Button>(R.id.copia_firma).setOnClickListener { copia(firma(this)) }
    }

    override fun onResume() {
        super.onResume()
        mostra()
    }

    private fun collega(altroAccount: Boolean = false) = esegui {
        when (val permesso = app.accesso.chiedi(altroAccount)) {
            is Permesso.DaChiedere ->
                finestraGoogle.launch(IntentSenderRequest.Builder(permesso.finestra.intentSender).build())
            is Permesso.Concesso -> app.aggiorna(permesso)
        }
    }

    private fun esegui(block: suspend () -> Unit) {
        if (lavoro?.isActive == true) return
        errore = null
        lavoro = lifecycleScope.launch {
            try {
                block()
            } catch (_: ClientRejected) {
                app.dati.problema = Problema.CLIENT
            } catch (_: AccessoAnnullato) {
                errore = R.string.annullato
            } catch (_: IOException) {
                errore = R.string.senza_rete
            }
            lavoro = null
            mostra()
        }
        mostra()
    }

    private fun mostra() {
        val dati = app.dati
        val collegato = dati.lettoIl != null
        val occupato = lavoro?.isActive == true
        val problema = dati.problema

        findViewById<TextView>(R.id.titolo).setText(if (collegato) R.string.pronto_titolo else R.string.collega_titolo)
        findViewById<TextView>(R.id.spiegazione).setText(if (collegato) R.string.pronto_testo else R.string.collega_spiegazione)

        val messaggio = when {
            occupato -> R.string.lettura
            errore != null -> errore
            problema == Problema.CLIENT -> R.string.client_testo
            problema == Problema.FILE_ASSENTE -> R.string.file_assente_testo
            problema == Problema.FILE_NON_VALIDO -> R.string.file_non_valido_testo
            problema == Problema.ACCESSO && collegato -> R.string.accesso_testo
            else -> null
        }
        findViewById<TextView>(R.id.messaggio).apply {
            isVisible = messaggio != null
            messaggio?.let(::setText)
        }
        findViewById<View>(R.id.dati_client).isVisible = problema == Problema.CLIENT && !occupato
        findViewById<TextView>(R.id.pacchetto).text = packageName
        findViewById<TextView>(R.id.firma).text = firma(this)

        val anteprima = findViewById<FrameLayout>(R.id.anteprima)
        anteprima.isVisible = collegato
        anteprima.removeAllViews()
        if (collegato) {
            val vista = disegna(this, contenuto(this, dati, LocalDate.now()), Forma.LARGO).apply(this, anteprima)
            // È solo un'anteprima: la descrizione la legge comunque TalkBack
            vista.isClickable = false
            anteprima.addView(vista)
        }

        val daCollegare = !collegato || problema == Problema.ACCESSO
        findViewById<Button>(R.id.collega).apply {
            isVisible = daCollegare
            isEnabled = !occupato
            setText(if (collegato) R.string.ricollega else R.string.collega)
        }
        findViewById<Button>(R.id.aggiungi).isVisible = collegato && !widgetPresente() && puoAggiungere()
        findViewById<Button>(R.id.aggiorna).apply {
            isVisible = collegato && !daCollegare
            isEnabled = !occupato
        }
        findViewById<Button>(R.id.altro_account).apply {
            isVisible = problema == Problema.FILE_ASSENTE
            isEnabled = !occupato
        }
        findViewById<Button>(R.id.scollega).apply {
            isVisible = collegato
            isEnabled = !occupato
        }
        findViewById<TextView>(R.id.ultima_lettura).apply {
            isVisible = collegato
            dati.lettoIl?.let {
                text = getString(
                    R.string.ultima_lettura,
                    DateFormat.getDateTimeInstance(DateFormat.LONG, DateFormat.SHORT).format(Date(it)),
                )
            }
        }
    }

    private val manager get() = AppWidgetManager.getInstance(this)
    private val widget get() = ComponentName(this, CuriositaWidget::class.java)
    private fun widgetPresente() = manager.getAppWidgetIds(widget).isNotEmpty()
    private fun puoAggiungere() = manager.isRequestPinAppWidgetSupported

    private fun aggiungiWidget() {
        manager.requestPinAppWidget(widget, null, null)
    }

    private fun copia(testo: String) {
        getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(testo, testo))
    }
}

/** SHA-1 della chiave di firma, come lo chiede Google Cloud. */
fun firma(context: Context): String {
    val manager = context.packageManager
    val certificato = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        manager.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
            .signingInfo?.apkContentsSigners?.firstOrNull()
    } else {
        @Suppress("DEPRECATION")
        manager.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES).signatures?.firstOrNull()
    } ?: return ""
    return MessageDigest.getInstance("SHA-1").digest(certificato.toByteArray())
        .joinToString(":") { "%02X".format(it) }
}
