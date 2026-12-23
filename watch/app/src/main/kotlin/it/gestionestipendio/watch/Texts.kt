package it.gestionestipendio.watch

import it.gestionestipendio.watch.core.Curiosita
import it.gestionestipendio.watch.core.DailyBudget
import it.gestionestipendio.watch.core.ExpectedSalary
import it.gestionestipendio.watch.core.Snapshot
import it.gestionestipendio.watch.core.accountBalance
import it.gestionestipendio.watch.core.computeDailyBudget
import it.gestionestipendio.watch.core.computeTimeline
import it.gestionestipendio.watch.core.curiositaDelGiorno
import it.gestionestipendio.watch.core.formatEuro
import it.gestionestipendio.watch.core.monthKeyOf
import it.gestionestipendio.watch.core.spendSlices
import it.gestionestipendio.watch.core.tutteLeCuriosita
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

private const val STALE_DAYS = 3
private const val REST_COLOR = "#94a3b8"
private const val NEUTRAL_COLOR = "#64748b"

// Lo spazio unificatore tiene insieme giorno e mese
private val dayMonth = DateTimeFormatter.ofPattern("d\u00a0MMMM", Locale.ITALIAN)
private val weekday = DateTimeFormatter.ofPattern("EEEE d\u00a0MMMM", Locale.ITALIAN)
private val time = DateTimeFormatter.ofPattern("HH:mm")
private val dayAndTime = DateTimeFormatter.ofPattern("d/M HH:mm")

/** Per il quadrante, dove non c'è spazio per i centesimi. Arrotonda per difetto: mai promettere di più. */
fun formatShortEuro(value: Double): String = "€" + kotlin.math.floor(value).toLong()

/** "a dicembre", "ad aprile" */
fun inMonth(date: LocalDate): String {
    val name = date.month.getDisplayName(java.time.format.TextStyle.FULL, Locale.ITALIAN)
    return "${if (name.startsWith("a")) "ad" else "a"} $name"
}

private fun syncDate(millis: Long) = Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault())

fun formatSyncTime(millis: Long, today: LocalDate): String =
    syncDate(millis).let { if (it.toLocalDate() == today) it.format(time) else it.format(dayAndTime) }

data class Slice(val label: String, val value: Double, val color: String)

/** Cifra in primo piano con le parole che la spiegano, come nella Home della PWA. */
data class Headline(val title: String, val amount: Double, val note: String, val missing: Boolean = false)

/** Quanto manca allo stipendio, o da quanto è in ritardo. */
data class Payday(val days: Int, val late: Boolean, val label: String, val date: String) {
    val big get() = if (days == 0) "Oggi" else days.toString()
}

/** Le cifre mostrate da app, riquadri e quadrante. */
class Summary(snapshot: Snapshot, today: LocalDate, val skipped: Int = 0) {
    private val state = snapshot.state
    private val timeline = computeTimeline(state)
    private val expected: ExpectedSalary? =
        state.stipendioAtteso?.takeIf { it.data.length == 10 && it.monthKey.length == 7 }
    private val budget: DailyBudget? = expected?.let { computeDailyBudget(state, timeline, it, today) }
    private val month = timeline.find { it.monthKey == monthKeyOf(today) }

    val account = accountBalance(state, timeline, budget)
    val spent = month?.usciteNette ?: 0.0
    val spentLabel = "spesi ${inMonth(today)}"

    val slices = spendSlices(month?.byCategory.orEmpty()).map {
        val color = if (it.categories.size > 1) REST_COLOR else state.colori[it.label].orEmpty().ifEmpty { NEUTRAL_COLOR }
        Slice(it.label, it.value, color)
    }

    val headline: Headline = when {
        expected == null || budget == null ->
            Headline("Sul conto", account, "Scegli la data dello stipendio dal telefono")
        budget.disponibile < 0 ->
            Headline("Mancano", -budget.disponibile, "per arrivare allo stipendio", missing = true)
        budget.alGiorno != null ->
            Headline("Puoi spendere", budget.alGiorno!!, "al giorno fino al ${LocalDate.parse(expected.data).format(dayMonth)}")
        else -> Headline("Puoi spendere ancora", budget.disponibile, "fino allo stipendio")
    }
    val hasBudget = budget != null

    val payday: Payday? = if (expected == null || budget == null) null else {
        val date = LocalDate.parse(expected.data)
        val days = maxOf(budget.daysLeft, budget.daysLate)
        val noun = if (days == 1) "giorno" else "giorni"
        when {
            budget.daysLate > 0 -> Payday(days, true, "$noun di ritardo", "Previsto ${date.format(weekday)}")
            days == 0 -> Payday(0, false, "arriva lo stipendio", date.format(weekday))
            else -> Payday(days, false, "$noun allo stipendio", date.format(weekday))
        }
    }

    private val curiosities = tutteLeCuriosita(state, today)
    val curiosity: Curiosita? = curiositaDelGiorno(curiosities, today, skipped)
    val moreCuriosities = curiosities.size > 1

    /** Le cifre vecchie si riconoscono: potrebbero mancare spese già scritte sul telefono. */
    val staleNote: String? = syncDate(snapshot.syncedAtMillis).toLocalDate()
        .takeIf { ChronoUnit.DAYS.between(it, today) >= STALE_DAYS }
        ?.let { "Dati fermi al ${it.format(dayMonth)}" }
}

/** Uno spicchio disegnato: gradi da mezzogiorno in senso orario. */
data class Arc(val start: Float, val sweep: Float, val color: String)

/**
 * Come Ring.tsx: anche una parte piccola resta visibile e le estremità tonde non si toccano.
 * [gap] è lo spazio in gradi tra due spicchi, estremità comprese.
 */
fun ringArcs(slices: List<Slice>, gap: Float): List<Arc> {
    if (slices.size == 1) return listOf(Arc(0f, 360f, slices[0].color))
    val total = slices.sumOf { it.value }
    val lengths = slices.map { maxOf(gap + 2f, (it.value / total * 360).toFloat()) }
    val scale = 360f / lengths.sum()
    var start = 0f
    return slices.zip(lengths) { slice, length ->
        Arc(start + gap / 2, maxOf(0.5f, length * scale - gap), slice.color).also { start += length * scale }
    }
}
