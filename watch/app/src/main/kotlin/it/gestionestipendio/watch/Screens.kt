package it.gestionestipendio.watch

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.CompactButton
import androidx.wear.compose.material3.CompactButtonDefaults
import androidx.wear.compose.material3.ColorScheme
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import androidx.wear.compose.material3.TextButton
import it.gestionestipendio.watch.core.FrequentExpense
import it.gestionestipendio.watch.core.frequentExpenses
import it.gestionestipendio.watch.core.matchCategory
import it.gestionestipendio.watch.core.monthKeyOf

private val Emerald = Color(0xFF6EE7B7)

@Composable
fun WatchTheme(content: @Composable () -> Unit) = MaterialTheme(
    colorScheme = ColorScheme(
        primary = Emerald,
        primaryDim = Color(0xFF34D399),
        primaryContainer = Color(0xFF065F46),
        onPrimary = Color(0xFF022C22),
        onPrimaryContainer = Color(0xFFD1FAE5),
    ),
    content = content,
)

@Composable
private fun ListScreen(content: TransformingLazyColumnScope.() -> Unit) {
    val listState = rememberTransformingLazyColumnState()
    ScreenScaffold(scrollState = listState) { padding ->
        TransformingLazyColumn(state = listState, contentPadding = padding, content = content)
    }
}

private fun TransformingLazyColumnScope.note(text: String, color: Color? = null) = item {
    Text(
        text,
        Modifier.fillMaxWidth().padding(horizontal = 8.dp),
        color = color ?: MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodySmall,
        textAlign = TextAlign.Center,
    )
}

private fun TransformingLazyColumnScope.row(label: String, value: String) = item {
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            label, Modifier.weight(1f).padding(end = 6.dp),
            style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
        Text(value, style = MaterialTheme.typography.bodyMedium, maxLines = 1)
    }
}

@Composable
fun HomeScreen(state: UiState, onAdd: () -> Unit, onSync: () -> Unit, onLogin: () -> Unit) {
    val summary = remember(state.snapshot, state.today) { state.snapshot?.let { Summary(it, state.today) } }
    val error = MaterialTheme.colorScheme.error
    val primary = MaterialTheme.colorScheme.primary
    ListScreen {
        if (summary == null) {
            note(if (state.syncing) "Scarico i dati…" else "Nessun dato ancora scaricato")
        } else {
            item {
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        if (summary.principale == null) "Saldo" else "Puoi spendere",
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Text(
                        formatEuro(summary.principale ?: summary.saldo),
                        color = if (summary.negativo) error else primary,
                        style = MaterialTheme.typography.displaySmall,
                        maxLines = 1,
                    )
                    if (summary.principale != null) {
                        Text(summary.unita, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
            note(summary.periodo ?: "Imposta la data dello stipendio dall'app sul telefono")
            item {
                Button(onClick = onAdd, Modifier.fillMaxWidth()) {
                    Text("Aggiungi spesa", Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
                }
            }
            row("Spese di ${monthName(state.today)}", formatEuro(summary.speseMese))
            if (summary.principale != null) {
                row(if (summary.senzaDebiti) "Saldo senza i debiti" else "Saldo", formatEuro(summary.saldo))
            }
            if (summary.ultimeSpese.isNotEmpty()) item { ListHeader { Text("Ultime spese") } }
            for (expense in summary.ultimeSpese) {
                row(expense.descrizione.ifEmpty { "Senza descrizione" }, formatEuro(expense.importo))
            }
        }
        state.error?.let { note(it, error) }
        state.snapshot?.let { snapshot ->
            if (snapshot.waiting > 0) {
                note(if (snapshot.waiting == 1) "1 spesa da inviare a Drive" else "${snapshot.waiting} spese da inviare a Drive")
            }
            note("Aggiornato: ${formatSyncTime(snapshot.syncedAtMillis, state.today)}")
        }
        item {
            FilledTonalButton(
                onClick = if (state.loggedIn) onSync else onLogin,
                modifier = Modifier.fillMaxWidth(),
                enabled = !state.syncing,
            ) {
                Text(
                    when {
                        !state.loggedIn -> "Ricollega Google"
                        state.syncing -> "Sincronizzo…"
                        else -> "Sincronizza"
                    },
                )
            }
        }
    }
}

@Composable
fun LoginScreen(state: UiState, onStart: () -> Unit, onOpenPhone: (String) -> Unit) = ListScreen {
    val login = state.login
    when {
        !state.configured -> {
            item { ListHeader { Text("Manca un passo") } }
            note("Dal computer avvia \"2-collega-google.bat\", poi riapri l'app.")
        }
        login is Login.Waiting -> {
            note("Sul telefono apri")
            item { Text(login.code.verificationUrl.removePrefix("https://").removePrefix("www."), style = MaterialTheme.typography.titleMedium) }
            note("e scrivi il codice")
            item {
                Text(
                    login.code.userCode,
                    color = MaterialTheme.colorScheme.primary,
                    style = MaterialTheme.typography.titleLarge,
                    maxLines = 1,
                )
            }
            item {
                FilledTonalButton(onClick = { onOpenPhone(login.code.verificationUrl) }, Modifier.fillMaxWidth()) {
                    Text("Apri sul telefono")
                }
            }
        }
        else -> {
            item { ListHeader { Text("Collega Google") } }
            note(if (login is Login.Failed) login.message else "Serve per leggere i dati dell'app dal tuo Drive.")
            item {
                Button(onClick = onStart, Modifier.fillMaxWidth(), enabled = login != Login.Starting) {
                    Text(if (login is Login.Failed) "Riprova" else "Collega")
                }
            }
        }
    }
}

@Composable
fun AddScreen(
    state: UiState,
    onDictate: () -> Unit,
    onType: () -> Unit,
    onFrequent: (FrequentExpense) -> Unit,
) {
    val frequent = remember(state.snapshot, state.today) {
        state.snapshot?.let { frequentExpenses(it.state, monthKeyOf(state.today)) }.orEmpty()
    }
    ListScreen {
        item { ListHeader { Text("Nuova spesa") } }
        item {
            Button(onClick = onDictate, Modifier.fillMaxWidth(), secondaryLabel = { Text("Caffè 1 euro e 20") }) { Text("Detta") }
        }
        item { FilledTonalButton(onClick = onType, Modifier.fillMaxWidth()) { Text("Scrivi l'importo") } }
        if (frequent.isNotEmpty()) item { ListHeader { Text("Frequenti") } }
        for (expense in frequent) item {
            FilledTonalButton(
                onClick = { onFrequent(expense) },
                modifier = Modifier.fillMaxWidth(),
                secondaryLabel = expense.importo?.let { { Text(formatEuro(it)) } },
            ) { Text(expense.descrizione, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
    }
}

/** Cifre digitate, con al massimo due decimali. */
internal fun typeKey(current: String, key: String): String = when {
    key == "⌫" -> current.dropLast(1)
    key == "," -> if (',' in current) current else current.ifEmpty { "0" } + ","
    current == "0" -> key
    ',' in current && current.substringAfter(',').length >= 2 -> current
    ',' !in current && current.length >= 5 -> current
    else -> current + key
}

@Composable
fun AmountScreen(draft: Draft, onDone: (Double) -> Unit) {
    var typed by rememberSaveable { mutableStateOf("") }
    val value = typed.replace(',', '.').toDoubleOrNull() ?: 0.0
    ScreenScaffold {
        Column(
            Modifier.fillMaxSize().padding(top = 22.dp, bottom = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (draft.descrizione.isNotEmpty()) {
                Text(draft.descrizione, Modifier.padding(horizontal = 44.dp), maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelSmall)
            }
            Text(
                "${typed.ifEmpty { "0" }} €",
                color = MaterialTheme.colorScheme.primary,
                style = MaterialTheme.typography.titleLarge,
                maxLines = 1,
            )
            for (keys in listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf(",", "0", "⌫"))) {
                Row(Modifier.weight(1f).fillMaxWidth(0.72f)) {
                    for (key in keys) {
                        TextButton(
                            onClick = { typed = typeKey(typed, key) },
                            modifier = Modifier.weight(1f).semantics { if (key == "⌫") contentDescription = "Cancella" },
                        ) { Text(key, style = MaterialTheme.typography.titleMedium) }
                    }
                }
            }
            Button(
                onClick = { onDone(value) },
                enabled = value > 0,
                modifier = Modifier.fillMaxWidth(0.42f),
                contentPadding = CompactButtonDefaults.ContentPadding,
            ) { Text("OK", Modifier.fillMaxWidth(), textAlign = TextAlign.Center) }
        }
    }
}

@Composable
fun ConfirmScreen(
    state: UiState,
    onAmount: () -> Unit,
    onDescription: () -> Unit,
    onCategory: () -> Unit,
    onSave: () -> Unit,
) {
    val draft = state.draft
    val category = draft.catManuale ?: matchCategory(draft.descrizione, state.snapshot?.state?.rules.orEmpty())
    ListScreen {
        item {
            TextButton(onClick = onAmount, Modifier.fillMaxWidth()) {
                Text(
                    draft.importo?.let(::formatEuro) ?: "Importo",
                    color = MaterialTheme.colorScheme.primary,
                    style = MaterialTheme.typography.displaySmall,
                    maxLines = 1,
                )
            }
        }
        item {
            Button(onClick = onSave, Modifier.fillMaxWidth(), enabled = draft.importo != null) {
                Text("Salva", Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
            }
        }
        item { ChoiceButton(draft.descrizione.ifEmpty { "Scrivi cos'è" }, "Cambia descrizione", onDescription) }
        item { ChoiceButton(category, "Cambia categoria", onCategory) }
    }
}

/** Basso, così tutte le scelte stanno in una schermata. */
@Composable
private fun ChoiceButton(text: String, action: String, onClick: () -> Unit) =
    CompactButton(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        colors = ButtonDefaults.filledTonalButtonColors(),
    ) {
        Text(
            text,
            Modifier.fillMaxWidth().semantics { contentDescription = "$action: $text" },
            maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center,
        )
    }

@Composable
fun CategoryScreen(state: UiState, onPick: (String?) -> Unit) = ListScreen {
    val auto = matchCategory(state.draft.descrizione, state.snapshot?.state?.rules.orEmpty())
    item { ListHeader { Text("Categoria") } }
    for (name in state.snapshot?.state?.categorie.orEmpty()) item {
        // Come nella PWA: scegliere quella riconosciuta torna alla scelta automatica
        FilledTonalButton(onClick = { onPick(name.takeIf { it != auto }) }, Modifier.fillMaxWidth()) {
            Text(name, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}
