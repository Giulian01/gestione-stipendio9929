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
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class BudgetComplicationService : SuspendingComplicationDataSourceService() {
    override fun getPreviewData(type: ComplicationType): ComplicationData? = build(type, "€25", "25,00 € al giorno")

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        val summary = withContext(Dispatchers.IO) { repository.snapshot() }?.let { Summary(it, LocalDate.now()) }
        val amount = summary?.principale
        val long = when {
            amount != null -> "${formatEuro(amount)} ${summary.unita}"
            summary != null -> "Saldo ${formatEuro(summary.saldo)}"
            else -> "Apri per collegare"
        }
        return build(request.complicationType, amount?.let(::formatShortEuro) ?: "--", long)
    }

    private fun build(type: ComplicationType, short: String, long: String): ComplicationData? {
        val description = PlainComplicationText.Builder("Puoi spendere: $long").build()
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
