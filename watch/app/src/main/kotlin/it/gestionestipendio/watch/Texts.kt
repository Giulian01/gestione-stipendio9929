package it.gestionestipendio.watch

import it.gestionestipendio.watch.core.DailyBudget
import it.gestionestipendio.watch.core.ExpectedSalary
import it.gestionestipendio.watch.core.Snapshot
import it.gestionestipendio.watch.core.computeDailyBudget
import it.gestionestipendio.watch.core.computeTimeline
import it.gestionestipendio.watch.core.homeBalance
import it.gestionestipendio.watch.core.monthKeyOf
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

private val currency = ThreadLocal.withInitial { NumberFormat.getCurrencyInstance(Locale.ITALY) }

fun formatEuro(value: Double): String = currency.get()!!.format(value)

/** Per il quadrante, dove non c'è spazio per i centesimi. Arrotonda per difetto: mai promettere di più. */
fun formatShortEuro(value: Double): String = "€" + kotlin.math.floor(value).toLong()

fun monthName(date: LocalDate): String = date.month.getDisplayName(TextStyle.FULL, Locale.ITALIAN)

fun formatMonth(monthKey: String): String =
    YearMonth.parse(monthKey).let { "${it.month.getDisplayName(TextStyle.FULL, Locale.ITALIAN)} ${it.year}" }

/** Le cifre mostrate da app, riquadro e quadrante. */
class Summary(snapshot: Snapshot, today: LocalDate) {
    val state = snapshot.state
    private val timeline = computeTimeline(state)
    val expected: ExpectedSalary? = state.stipendioAtteso?.takeIf { it.data.length == 10 && it.monthKey.length == 7 }
    val budget: DailyBudget? = expected?.let { computeDailyBudget(state, timeline, it, today) }
    val saldo = homeBalance(state, timeline)
    val senzaDebiti = state.mostraLiquiditaNetta
    val speseMese = timeline.find { it.monthKey == monthKeyOf(today) }?.usciteNette ?: 0.0
    val ultimeSpese = state.months[monthKeyOf(today)]?.uscite.orEmpty().asReversed()
        .sortedByDescending { it.data.orEmpty() }.take(3)

    /** La cifra principale: al giorno, oppure quanto resta se lo stipendio è in ritardo. */
    val principale: Double? = budget?.let { it.alGiorno ?: it.disponibile }
    val unita: String = if (budget?.alGiorno == null) "ancora disponibili" else "al giorno"
    val negativo = (budget?.disponibile ?: 0.0) < 0

    val periodo: String? = budget?.let { b ->
        when {
            b.daysLeft == 1 -> "Per 1 giorno"
            b.daysLeft > 1 -> "Per ${b.daysLeft} giorni"
            b.daysLate == 0 -> "Stipendio previsto oggi"
            b.daysLate == 1 -> "Stipendio previsto ieri"
            else -> "Stipendio in ritardo di ${b.daysLate} giorni"
        }
    }
}

private val time = DateTimeFormatter.ofPattern("HH:mm")
private val dayAndTime = DateTimeFormatter.ofPattern("d/M HH:mm")

fun formatSyncTime(millis: Long, today: LocalDate): String {
    val at = Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault())
    return if (at.toLocalDate() == today) at.format(time) else at.format(dayAndTime)
}
