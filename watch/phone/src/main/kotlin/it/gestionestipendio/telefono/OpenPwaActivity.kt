package it.gestionestipendio.telefono

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.widget.Toast

private val PWA: Uri = Uri.parse("https://gestione-stipendio9929.vercel.app/")

/**
 * Intent che apre la PWA installata. Android manderebbe il link al browser: la PWA si riconosce
 * perché gestisce quell'indirizzo ma non un sito qualsiasi. Se non c'è, si apre il browser.
 */
fun intentPwa(context: Context): Intent {
    fun gestori(uri: Uri) = context.packageManager
        .queryIntentActivities(
            Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE),
            PackageManager.MATCH_ALL,
        )
        .map { it.activityInfo.packageName }
    val browser = gestori(Uri.parse("https://example.com/")).toSet()
    val pwa = gestori(PWA).firstOrNull { it !in browser }
    return Intent(Intent.ACTION_VIEW, PWA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).setPackage(pwa)
}

/** Il tocco sul widget passa di qui, così la PWA si trova anche se è stata installata dopo. */
class OpenPwaActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        try {
            startActivity(intentPwa(this))
            AggiornaWorker.traPoco(this)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.nessun_browser, Toast.LENGTH_LONG).show()
        }
        finish()
    }
}
