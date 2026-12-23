package it.gestionestipendio.watch

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ColorScheme
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.LocalContentColor
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import androidx.wear.compose.material3.TimeText
import androidx.wear.compose.material3.Typography
import it.gestionestipendio.watch.core.formatEuro

private val HostGrotesk = FontFamily(Font(R.font.host_grotesk), Font(R.font.host_grotesk_bold, FontWeight.Bold))

@Composable
fun WatchTheme(content: @Composable () -> Unit) = MaterialTheme(
    colorScheme = ColorScheme(
        primary = Color(Palette.GREEN),
        primaryDim = Color(0xFF34D399),
        primaryContainer = Color(0xFF065F46),
        onPrimary = Color(0xFF022C22),
        onPrimaryContainer = Color(0xFFD1FAE5),
        // I grigi predefiniti tendono al viola
        surfaceContainerLow = Color(0xFF1E2021),
        surfaceContainer = Color(Palette.TRACK),
        surfaceContainerHigh = Color(0xFF3A3E40),
        onSurface = Color(Palette.WHITE),
        onSurfaceVariant = Color(Palette.DIM),
        outline = Color(0xFF85898B),
        outlineVariant = Color(0xFF4A4E50),
    ),
    typography = hostGrotesk(Typography()),
    content = content,
)

/** Il carattere della PWA, con titoli e cifre in grassetto. */
private fun hostGrotesk(base: Typography): Typography {
    fun TextStyle.host(weight: FontWeight) = copy(fontFamily = HostGrotesk, fontWeight = weight)
    return base.copy(
        displaySmall = base.displaySmall.host(FontWeight.Bold),
        titleLarge = base.titleLarge.host(FontWeight.Bold),
        titleMedium = base.titleMedium.host(FontWeight.Bold),
        titleSmall = base.titleSmall.host(FontWeight.Bold),
        labelMedium = base.labelMedium.host(FontWeight.Bold),
        bodyMedium = base.bodyMedium.host(FontWeight.Normal),
        bodySmall = base.bodySmall.host(FontWeight.Normal),
    )
}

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

@Composable
fun HomeScreen(state: UiState, onSync: () -> Unit, onLogin: () -> Unit, onAnother: () -> Unit) {
    val summary = remember(state.snapshot, state.today, state.skipped) {
        state.snapshot?.let { Summary(it, state.today, state.skipped) }
    }
    val error = MaterialTheme.colorScheme.error
    val listState = rememberTransformingLazyColumnState()
    // Il cerchio arriva al bordo dello schermo, dove di solito sta l'ora
    ScreenScaffold(scrollState = listState, timeText = { if (summary == null) TimeText() }) { padding ->
        TransformingLazyColumn(
            state = listState,
            contentPadding = if (summary == null) padding else PaddingValues(bottom = padding.calculateBottomPadding()),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (summary == null) note(if (state.syncing) "Scarico i dati…" else "Nessun dato ancora scaricato")
            else summaryItems(summary, onAnother)
            state.error?.let { note(it, error) }
            state.snapshot?.let { note("Aggiornato: ${formatSyncTime(it.syncedAtMillis, state.today)}") }
            item {
                FilledTonalButton(
                    onClick = if (state.loggedIn) onSync else onLogin,
                    modifier = Modifier.fillMaxWidth(0.8f),
                    enabled = !state.syncing,
                ) {
                    Text(
                        when {
                            !state.loggedIn -> "Ricollega Google"
                            state.syncing -> "Aggiorno…"
                            else -> "Aggiorna"
                        },
                        Modifier.fillMaxWidth(), textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}

private fun TransformingLazyColumnScope.summaryItems(summary: Summary, onAnother: () -> Unit) {
    item { SpendingRing(summary) }
    summary.staleNote?.let { note(it) }
    item {
        val headline = summary.headline
        ColorCard(if (headline.missing) Palette.ROSE else Palette.GREEN) {
            CardText(headline.title)
            BigAmount(formatEuro(headline.amount))
            CardText(headline.note)
        }
    }
    summary.payday?.let { payday ->
        item {
            ColorCard(if (payday.late) Palette.ROSE else Palette.YELLOW) {
                BigAmount(if (payday.days == 0) payday.big else "${payday.big} ${payday.label.substringBefore(' ')}")
                CardText(if (payday.days == 0) payday.label else payday.label.substringAfter(' '))
                CardText(payday.date)
            }
        }
    }
    if (summary.hasBudget) item {
        ColorCard(Palette.SKY) {
            CardText("Sul conto")
            BigAmount(formatEuro(summary.account))
        }
    }
    summary.curiosity?.let { curiosity ->
        item {
            ColorCard(parseColor(curiosity.colore)) {
                Icon(
                    painterResource(CURIOSITY_ICONS.getValue(curiosity.icon)), null,
                    Modifier.size(36.dp), tint = Color(Palette.INK),
                )
                Text(curiosity.frase, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
                CardText(curiosity.battuta)
                Spacer(Modifier.height(4.dp))
                CardText("${formatEuro(curiosity.importo)} ${curiosity.dove}")
                if (summary.moreCuriosities) Box(
                    Modifier.size(48.dp).clip(CircleShape).clickable(onClick = onAnother),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(painterResource(R.drawable.ic_altra), "Un'altra curiosità", Modifier.size(24.dp), tint = Color(Palette.INK))
                }
            }
        }
    }
    if (summary.slices.isNotEmpty()) item { ListHeader { Text("Spese ${summary.spentLabel.removePrefix("spesi ")}") } }
    for (slice in summary.slices) item {
        Row(
            Modifier.fillMaxWidth(0.76f).padding(vertical = 3.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(12.dp).background(Color(parseColor(slice.color)), CircleShape))
            Text(
                slice.label, Modifier.weight(1f).padding(horizontal = 8.dp),
                style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            Text(formatEuro(slice.value), style = MaterialTheme.typography.titleSmall, maxLines = 1)
        }
    }
}

/** Le spese del mese per categoria: riempie lo schermo tondo. */
@Composable
private fun SpendingRing(summary: Summary) {
    val arcs = remember(summary) { ringArcs(summary.slices, gap = 14f) }
    Box(Modifier.fillMaxWidth().aspectRatio(1f).padding(6.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val width = 17.dp.toPx()
            val size = Size(size.width - width, size.height - width)
            val corner = Offset(width / 2, width / 2)
            if (arcs.isEmpty()) drawArc(Color(Palette.TRACK), 0f, 360f, false, corner, size, style = Stroke(width))
            for (arc in arcs) drawArc(
                Color(parseColor(arc.color)), arc.start - 90f, arc.sweep, false, corner, size,
                style = Stroke(width, cap = if (arcs.size == 1) StrokeCap.Butt else StrokeCap.Round),
            )
        }
        Column(Modifier.padding(horizontal = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            BigAmount(formatEuro(summary.spent), 36)
            Text(summary.spentLabel, color = Color(Palette.DIM), style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun ColorCard(color: Int, content: @Composable ColumnScope.() -> Unit) =
    CompositionLocalProvider(LocalContentColor provides Color(Palette.INK)) {
        Column(
            Modifier.fillMaxWidth(0.92f).background(Color(color), RoundedCornerShape(26.dp))
                .padding(horizontal = 18.dp, vertical = 12.dp),
            // Al centro: i lati dello schermo tondo tagliano prima gli angoli
            horizontalAlignment = Alignment.CenterHorizontally,
            content = content,
        )
    }

@Composable
private fun CardText(text: String) =
    Text(text, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)

/** Si rimpicciolisce invece di andare a capo o perdere cifre. */
@Composable
private fun BigAmount(text: String, maxSize: Int = 30) = BasicText(
    text,
    style = MaterialTheme.typography.displaySmall.copy(color = LocalContentColor.current),
    maxLines = 1,
    autoSize = TextAutoSize.StepBased(minFontSize = 16.sp, maxFontSize = maxSize.sp),
)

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
