package it.gestionestipendio.watch

import android.app.PendingIntent
import android.content.Intent
import android.graphics.drawable.Icon
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.MonochromaticImage
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingComplicationDataSourceService
import it.gestionestipendio.watch.core.formatEuro
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class BudgetComplicationService : SuspendingComplicationDataSourceService() {
    override fun getPreviewData(type: ComplicationType): ComplicationData? = build(type, "€25", "Puoi spendere 25,00 €")

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        val summary = withContext(Dispatchers.IO) { summary() }
        val headline = summary?.headline
        // La cifra breve non ha parole accanto: quando i soldi mancano resta 0
        val short = if (summary?.hasBudget != true) "--" else formatShortEuro(if (headline!!.missing) 0.0 else headline.amount)
        val long = headline?.let { "${it.title} ${formatEuro(it.amount)}" } ?: "Apri per collegare"
        return build(request.complicationType, short, long)
    }

    private fun build(type: ComplicationType, short: String, long: String): ComplicationData? {
        val description = PlainComplicationText.Builder(long).build()
        val image = MonochromaticImage.Builder(Icon.createWithResource(this, R.drawable.ic_wallet)).build()
        val tap = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return when (type) {
            ComplicationType.SHORT_TEXT ->
                ShortTextComplicationData.Builder(PlainComplicationText.Builder(short).build(), description)
                    .setMonochromaticImage(image).setTapAction(tap).build()
            ComplicationType.LONG_TEXT ->
                LongTextComplicationData.Builder(PlainComplicationText.Builder(long).build(), description)
                    .setMonochromaticImage(image).setTapAction(tap).build()
            else -> null
        }
    }
}
