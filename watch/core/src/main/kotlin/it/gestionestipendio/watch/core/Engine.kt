package it.gestionestipendio.watch.core

import java.time.LocalDate
import java.time.YearMonth
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.floor

/*
 * Copia dei calcoli della PWA (financeEngine, balanceRestart, dailyBudget, goals, debts, recurrence,
 * frequentExpenses). ParityTest confronta i risultati con quelli prodotti dal codice TypeScript.
 */

data class DailyBudget(
    val saldo: Double,
    val debiti: Double,
    val risparmi: Double,
    val ricorrentiMancanti: Double,
    val bustaNonArrivata: Double,
    val disponibile: Double,
    val daysLeft: Int,
    val daysLate: Int,
    /** null quando la data prevista è arrivata o passata. */
    val alGiorno: Double?,
)

data class FrequentExpense(
    val descrizione: String,
    /** null se l'importo cambia sempre e va scritto. */
    val importo: Double?,
    val tipologia: String,
    val catManuale: String?,
)

data class ComputedMonth(
    val monthKey: String,
    val usciteNette: Double,
    val bustaNelSaldo: Double,
    val saldoFinale: Double,
    val byCategory: Map<String, Double>,
)

/** Math.round di JavaScript: i mezzi centesimi vanno verso l'alto anche se negativi. */
private fun round2(value: Double) = floor(value * 100 + 0.5) / 100

internal const val JS_SPACE = "[\\s\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]"
private val SPACES = Regex("$JS_SPACE+")
private val TYPO = Regex("\\brevolout\\b", RegexOption.IGNORE_CASE)

fun normalizeTypo(text: String): String = text.replace(SPACES, " ").trim(' ').replace(TYPO, "Revolut")

internal fun normalizeKey(text: String) = normalizeTypo(text).lowercase(Locale.ROOT)

fun monthKeyOf(date: LocalDate): String = YearMonth.from(date).toString()

fun matchCategory(descrizione: String, rules: List<Rule>): String {
    if (normalizeTypo(descrizione).isEmpty()) return "Altro"
    val low = descrizione.lowercase(Locale.ROOT)
    return rules.firstOrNull { it.keyword.isNotEmpty() && low.contains(it.keyword.lowercase(Locale.ROOT)) }
        ?.categoria ?: "Altro"
}

fun effectiveCategory(expense: Movement, rules: List<Rule>): String {
    val manual = expense.catManuale?.replace(Regex("^$JS_SPACE+|$JS_SPACE+$"), "")
    return when {
        !manual.isNullOrEmpty() -> manual
        expense.isInvestimento -> "Investimenti"
        else -> matchCategory(expense.descrizione, rules)
    }
}

private fun residualDebt(debt: Debt): Double =
    if (debt.stato == "Saldato") 0.0
    else maxOf(0.0, round2(debt.importo - round2(debt.pagamenti.fold(0.0, Double::plus))))

private fun totalSetAside(goals: List<List<Double>>): Double =
    round2(goals.fold(0.0) { sum, deposits -> sum + maxOf(0.0, round2(deposits.fold(0.0, Double::plus))) })

private fun Restart.isAfter(monthKey: String, movement: Movement): Boolean {
    if (!movement.data.isNullOrEmpty() && movement.data != data) return movement.data > data
    if (movement.data.isNullOrEmpty() && monthKey < this.monthKey) return false
    val ref = if (movement.recurringId.isNullOrEmpty()) movement.id else "$monthKey/${movement.recurringId}"
    return ref !in movimentiCompresi
}

private fun Restart.salaryAfter(month: Month): Double = when {
    month.monthKey > monthKey || month.monthKey == bustaInArrivo -> month.bustaPaga
    month.monthKey == monthKey -> month.bustaPaga - bustaCompresa
    else -> 0.0
}

private fun Restart.netAfter(month: Month): Double {
    var net = salaryAfter(month)
    if (month.monthKey > monthKey) net += month.paghetta
    else if (month.monthKey == monthKey) net += month.paghetta - paghettaCompresa
    for (income in month.altreEntrate) if (isAfter(month.monthKey, income)) net += income.importo
    for (expense in month.uscite) if (isAfter(month.monthKey, expense)) net -= expense.importo
    return net
}

private fun emptyMonth(monthKey: String) = Month(monthKey, 0.0, 0.0, emptyList(), emptyList())

fun computeTimeline(state: FinanceState): List<ComputedMonth> {
    val restart = state.ripartenza
    val months = state.months.toSortedMap()
    if (restart != null) months.getOrPut(restart.monthKey) { emptyMonth(restart.monthKey) }
    var running = state.saldoIniziale
    var restartSaldo = restart?.saldo ?: 0.0
    return months.values.map { m ->
        val altre = m.altreEntrate.fold(0.0) { sum, item -> sum + item.importo }
        var uscite = 0.0
        val byCategory = linkedMapOf<String, Double>()
        for (u in m.uscite) {
            uscite += u.importo
            byCategory.merge(effectiveCategory(u, state.rules), u.importo, Double::plus)
        }
        var saldoFinale = running + (m.bustaPaga + m.paghetta + altre) - uscite
        if (restart != null) {
            val net = restart.netAfter(m)
            if (m.monthKey <= restart.monthKey) restartSaldo += net
            if (m.monthKey >= restart.monthKey) {
                saldoFinale = if (m.monthKey == restart.monthKey) restartSaldo else running + net
            }
        }
        running = saldoFinale
        ComputedMonth(m.monthKey, uscite, restart?.salaryAfter(m) ?: m.bustaPaga, saldoFinale, byCategory)
    }
}

private fun monthIndex(monthKey: String): Int = YearMonth.parse(monthKey).let { it.year * 12 + it.monthValue - 1 }

private fun isDueInMonth(rec: Recurring, monthKey: String): Boolean {
    if (!rec.meseFine.isNullOrEmpty() && monthKey > rec.meseFine) return false
    if (rec.meseInizio.isNullOrEmpty()) return true
    val interval = when (rec.frequenza) {
        "trimestrale" -> 3
        "annuale" -> 12
        else -> 1
    }
    val distance = monthIndex(monthKey) - monthIndex(rec.meseInizio)
    return distance >= 0 && distance % interval == 0
}

private fun missingRecurring(month: Month, recurring: List<Recurring>): List<Recurring> {
    val activeIds = recurring.filter { it.attiva }.map { it.id }.toSet()
    val linked = mutableSetOf<String>()
    val unlinked = mutableMapOf<String, Int>()
    for (u in month.uscite) {
        if (!u.recurringId.isNullOrEmpty() && u.recurringId in activeIds) linked += u.recurringId
        else if (u.tipologia == "SI" && u.descrizione.isNotEmpty()) unlinked.merge(normalizeKey(u.descrizione), 1, Int::plus)
    }
    return recurring.filter { rec ->
        if (!rec.attiva || rec.id in linked || !isDueInMonth(rec, month.monthKey)) return@filter false
        val key = normalizeKey(rec.descrizione)
        val available = unlinked[key] ?: 0
        if (available > 0) unlinked[key] = available - 1
        available == 0
    }
}

private fun recurringDate(monthKey: String, rec: Recurring): String {
    val typical = if (rec.giornoTipico == 0.0) 1 else floor(rec.giornoTipico + 0.5).toInt()
    val day = typical.coerceIn(1, YearMonth.parse(monthKey).lengthOfMonth())
    return "$monthKey-${day.toString().padStart(2, '0')}"
}

private fun nextMonthKey(monthKey: String) = YearMonth.parse(monthKey).plusMonths(1).toString()

/** Spese fisse dei mesi dopo quello in corso che cadono prima dello stipendio e che il saldo non conta ancora. */
private fun upcomingFixedExpenses(
    state: FinanceState,
    expected: ExpectedSalary,
    today: LocalDate,
    lastCountedKey: String,
): Double {
    val restartDate = state.ripartenza?.data.orEmpty()
    val lastKey = expected.data.take(7)
    var total = 0.0
    var key = nextMonthKey(monthKeyOf(today))
    while (key <= lastKey) {
        val month = state.months[key] ?: emptyMonth(key)
        for (rec in missingRecurring(month, state.recurring)) {
            val date = recurringDate(key, rec)
            if (date >= restartDate && date < expected.data) total += rec.importo
        }
        if (key > lastCountedKey) for (u in month.uscite) {
            val date = u.data.orEmpty()
            if (u.tipologia == "SI" && date >= today.toString() && date < expected.data) total += u.importo
        }
        key = nextMonthKey(key)
    }
    return total
}

fun computeDailyBudget(
    state: FinanceState,
    timeline: List<ComputedMonth>,
    expected: ExpectedSalary,
    today: LocalDate,
): DailyBudget {
    val days = ChronoUnit.DAYS.between(today, LocalDate.parse(expected.data)).toInt()
    val currentKey = monthKeyOf(today)
    val lastKey = maxOf(expected.monthKey, currentKey)
    val counted = timeline.filter { it.monthKey <= lastKey }
    val saldo = counted.lastOrNull()?.saldoFinale ?: state.saldoIniziale
    val bustaNonArrivata = counted.filter { it.monthKey >= expected.monthKey }.fold(0.0) { sum, m -> sum + m.bustaNelSaldo }
    val currentMonth = state.months[currentKey] ?: emptyMonth(currentKey)
    val restartDate = state.ripartenza?.data.orEmpty()
    val ricorrentiMancanti = missingRecurring(currentMonth, state.recurring)
        .filter { recurringDate(currentKey, it) >= restartDate }
        .fold(0.0) { sum, r -> sum + r.importo } +
        upcomingFixedExpenses(state, expected, today, lastKey)
    val debiti = unpaidDebts(state)
    val risparmi = totalSetAside(state.goals)
    val disponibile = saldo - bustaNonArrivata - debiti - risparmi - ricorrentiMancanti
    return DailyBudget(
        saldo, debiti, risparmi, ricorrentiMancanti, bustaNonArrivata, disponibile,
        daysLeft = maxOf(0, days),
        daysLate = maxOf(0, -days),
        alGiorno = if (days > 0) maxOf(0.0, disponibile) / days else null,
    )
}

fun unpaidDebts(state: FinanceState): Double = state.debts.fold(0.0) { sum, d -> sum + residualDebt(d) }

/** Il saldo mostrato in cima alla Home della PWA. */
fun homeBalance(state: FinanceState, timeline: List<ComputedMonth>): Double {
    val saldo = timeline.lastOrNull()?.saldoFinale ?: state.saldoIniziale
    return if (state.mostraLiquiditaNetta) saldo - unpaidDebts(state) else saldo
}

fun frequentExpenses(state: FinanceState, currentMonthKey: String, limit: Int = 6): List<FrequentExpense> {
    val groups = linkedMapOf<String, MutableList<Movement>>()
    for (month in state.months.values.filter { it.monthKey <= currentMonthKey }.sortedBy { it.monthKey }.takeLast(6)) {
        for (u in month.uscite) {
            val name = normalizeKey(u.descrizione)
            if (name.isEmpty() || u.tipologia == "SI" || !u.recurringId.isNullOrEmpty() || u.isInvestimento || u.importo <= 0) continue
            groups.getOrPut(name) { mutableListOf() } += u
        }
    }
    return groups.values.filter { it.size >= 3 }.sortedByDescending { it.size }.take(limit).map { items ->
        val latest = items.last()
        FrequentExpense(latest.descrizione, usualAmount(items), latest.tipologia, latest.catManuale)
    }
}

private fun usualAmount(items: List<Movement>): Double? {
    val counts = items.groupingBy { it.importo }.eachCount()
    var best = items.first().importo
    for (item in items) if (counts.getValue(item.importo) >= counts.getValue(best)) best = item.importo
    return best.takeIf { counts.getValue(it) * 2 >= items.size }
}
