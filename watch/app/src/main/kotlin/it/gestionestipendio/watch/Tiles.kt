package it.gestionestipendio.watch

import androidx.concurrent.futures.CallbackToFutureAdapter
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.ContainerDimension
import androidx.wear.protolayout.DimensionBuilders.degrees
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.DimensionBuilders.wrap
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.LayoutElementBuilders.Box
import androidx.wear.protolayout.LayoutElementBuilders.Column
import androidx.wear.protolayout.LayoutElementBuilders.FontStyle
import androidx.wear.protolayout.LayoutElementBuilders.Image
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.LayoutElementBuilders.Row
import androidx.wear.protolayout.LayoutElementBuilders.Spacer
import androidx.wear.protolayout.ModifiersBuilders.Background
import androidx.wear.protolayout.ModifiersBuilders.Clickable
import androidx.wear.protolayout.ModifiersBuilders.Corner
import androidx.wear.protolayout.ModifiersBuilders.Modifiers
import androidx.wear.protolayout.ModifiersBuilders.Padding
import androidx.wear.protolayout.ModifiersBuilders.Semantics
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.StateBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.protolayout.TypeBuilders.StringProp
import androidx.wear.protolayout.expression.AppDataKey
import androidx.wear.protolayout.expression.DynamicBuilders.DynamicString
import androidx.wear.protolayout.expression.DynamicDataBuilders.DynamicDataValue
import androidx.wear.tiles.EventBuilders
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.ListenableFuture
import it.gestionestipendio.watch.core.formatEuro
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.concurrent.thread

val TILES = listOf(SummaryTile::class.java, SpendingTile::class.java, SalaryTile::class.java, CuriosityTile::class.java)

private const val STALE_MILLIS = 15 * 60 * 1000L

/** Un riquadro da scorrere accanto al quadrante: legge i dati salvati, il tocco apre l'app. */
abstract class DataTile(private val content: (Summary, LocalDate) -> LayoutElement) : TileService() {
    internal open fun beforeDrawing(request: RequestBuilders.TileRequest, today: LocalDate) = Unit

    override fun onTileRequest(request: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> = future {
        val today = LocalDate.now()
        beforeDrawing(request, today)
        val layout = tileLayout(summary(today), today, packageName, content)
        val midnight = today.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant()
        TileBuilders.Tile.Builder()
            .setResourcesVersion(BuildConfig.VERSION_NAME)
            .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(layout))
            // A mezzanotte cambiano giorni e curiosità; dopo una sincronizzazione ci pensa refreshSurfaces
            .setFreshnessIntervalMillis(maxOf(60_000L, midnight.toEpochMilli() - Instant.now().toEpochMilli()))
            .build()
    }

    override fun onTileResourcesRequest(request: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        future { tileResources() }

    /** Chi guarda il riquadro trova le spese appena scritte sul telefono, non quelle di tre ore prima. */
    @Suppress("UNCHECKED_CAST")
    override fun onRecentInteractionEventsAsync(events: List<EventBuilders.TileInteractionEvent>): ListenableFuture<Void> =
        future<Void?> {
            val seen = events.any { it.eventType == EventBuilders.TileInteractionEvent.ENTER }
            val syncedAt = repository.snapshot()?.syncedAtMillis ?: 0
            if (seen && System.currentTimeMillis() - syncedAt > STALE_MILLIS) SyncWorker.runSoon(this)
            null
        } as ListenableFuture<Void>

    private fun <T> future(block: () -> T): ListenableFuture<T> = CallbackToFutureAdapter.getFuture { completer ->
        thread { runCatching(block).onSuccess(completer::set).onFailure(completer::setException) }
        "riquadro"
    }
}

class SummaryTile : DataTile({ summary, _ -> summaryContent(summary) })
class SpendingTile : DataTile({ summary, _ -> spendingContent(summary) })
class SalaryTile : DataTile({ summary, _ -> salaryContent(summary) })
class CuriosityTile : DataTile({ summary, today -> curiosityContent(summary, today) }) {
    override fun beforeDrawing(request: RequestBuilders.TileRequest, today: LocalDate) {
        val (day, count) = request.currentState.keyToValueMapping[SKIPPED]?.stringValue?.split('/') ?: return
        val skipped = SkippedCuriosities(this)
        // Lo stesso tocco può arrivare due volte, o dopo che nell'app se n'è già chiesta un'altra
        if (day == today.toString() && count.toInt() > skipped.on(today)) skipped.set(today, count.toInt())
    }
}

internal val SKIPPED = AppDataKey<DynamicString>("saltate")

internal fun tileResources(): ResourceBuilders.Resources = ResourceBuilders.Resources.Builder()
    .setVersion(BuildConfig.VERSION_NAME)
    .apply {
        for ((name, id) in CURIOSITY_ICONS + ("altra" to R.drawable.ic_altra)) addIdToImageMapping(
            name,
            ResourceBuilders.ImageResource.Builder().setAndroidResourceByResId(
                ResourceBuilders.AndroidImageResourceByResId.Builder().setResourceId(id).build(),
            ).build(),
        )
    }
    .build()

internal fun tileLayout(
    summary: Summary?,
    today: LocalDate,
    packageName: String,
    content: (Summary, LocalDate) -> LayoutElement,
): LayoutElement {
    val activity = ActionBuilders.AndroidActivity.Builder()
        .setPackageName(packageName).setClassName(MainActivity::class.java.name).build()
    val open = Clickable.Builder().setId("apri")
        .setOnClick(ActionBuilders.LaunchAction.Builder().setAndroidActivity(activity).build()).build()
    return Box.Builder().setWidth(expand()).setHeight(expand())
        .setModifiers(Modifiers.Builder().setClickable(open).build())
        .addContent(
            if (summary == null) column(text("Apri l'app", 22f, bold = true), text("per collegare Google", 14f, Palette.DIM))
            else content(summary, today),
        )
        .build()
}

private fun text(value: String, size: Float, color: Int = Palette.WHITE, bold: Boolean = false, lines: Int = 1): LayoutElement =
    LayoutElementBuilders.Text.Builder()
        .setText(value).setMaxLines(lines)
        .setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_ELLIPSIZE)
        .setMultilineAlignment(LayoutElementBuilders.TEXT_ALIGN_CENTER)
        .setFontStyle(
            FontStyle.Builder().setSize(sp(size)).setColor(argb(color))
                .setWeight(if (bold) LayoutElementBuilders.FONT_WEIGHT_BOLD else LayoutElementBuilders.FONT_WEIGHT_NORMAL)
                .build(),
        )
        .build()

private fun space(size: Float): LayoutElement = Spacer.Builder().setWidth(dp(size)).setHeight(dp(size)).build()

private fun column(vararg items: LayoutElement?): LayoutElement =
    Column.Builder().apply { items.filterNotNull().forEach(::addContent) }.build()

private fun pill(
    color: Int,
    child: LayoutElement,
    radius: Float,
    width: ContainerDimension = wrap(),
    height: ContainerDimension = wrap(),
    padding: Float = 0f,
    click: Clickable? = null,
    label: String? = null,
): LayoutElement = Box.Builder().setWidth(width).setHeight(height)
    .setModifiers(
        Modifiers.Builder()
            .setBackground(Background.Builder().setColor(argb(color)).setCorner(Corner.Builder().setRadius(dp(radius)).build()).build())
            .setPadding(Padding.Builder().setAll(dp(padding)).build())
            .apply {
                click?.let(::setClickable)
                label?.let { setSemantics(Semantics.Builder().setContentDescription(StringProp.Builder(it).build()).build()) }
            }
            .build(),
    )
    .addContent(child).build()

private fun icon(name: String, size: Float): LayoutElement =
    Image.Builder().setResourceId(name).setWidth(dp(size)).setHeight(dp(size)).build()

/** Il cerchio lungo il bordo dello schermo, con [center] in mezzo. */
private fun ring(arcs: List<Arc>, thickness: Float, center: LayoutElement): LayoutElement {
    val arc = LayoutElementBuilders.Arc.Builder()
        .setAnchorAngle(degrees(0f)).setAnchorType(LayoutElementBuilders.ARC_ANCHOR_START)
    var at = 0f
    for (part in arcs) {
        if (part.start > at) arc.addContent(LayoutElementBuilders.ArcSpacer.Builder().setLength(degrees(part.start - at)).build())
        arc.addContent(
            LayoutElementBuilders.ArcLine.Builder().setLength(degrees(part.sweep)).setThickness(dp(thickness))
                .setColor(argb(parseColor(part.color))).build(),
        )
        at = part.start + part.sweep
    }
    return Box.Builder().setWidth(expand()).setHeight(expand())
        .setModifiers(Modifiers.Builder().setPadding(Padding.Builder().setAll(dp(4f)).build()).build())
        .addContent(arc.build()).addContent(center).build()
}

internal fun summaryContent(summary: Summary): LayoutElement {
    val headline = summary.headline
    fun figure(label: String, value: Double, color: Int): LayoutElement {
        val amount = formatEuro(value)
        // Una cifra non va mai tagliata, nemmeno con i caratteri grandi
        val size = if (amount.length > 10) 13f else 15f
        return pill(
            color, column(text(label, 13f, Palette.INK), text(amount, size, Palette.INK, bold = true)),
            radius = 20f, width = dp(96f), height = dp(50f),
        )
    }
    return column(
        text(headline.title, 15f),
        text(formatEuro(headline.amount), 34f, if (headline.missing) Palette.ROSE else Palette.GREEN, bold = true),
        pill(0, text(summary.staleNote ?: headline.note, 13f, Palette.DIM, lines = 2), 0f, width = dp(176f)),
        space(10f),
        Row.Builder()
            .addContent(figure("Spesi", summary.spent, Palette.ORANGE)).addContent(space(6f))
            .addContent(figure("Sul conto", summary.account, Palette.SKY)).build()
            .takeIf { summary.hasBudget },
        pill(Palette.ORANGE, text("${formatEuro(summary.spent)} ${summary.spentLabel}", 14f, Palette.INK, bold = true), 18f, padding = 10f)
            .takeIf { !summary.hasBudget },
    )
}

/** Si accorcia il nome, così l'importo accanto resta intero. */
private fun shorten(name: String) = if (name.length <= 12) name else name.take(11).trim() + "…"

internal fun spendingContent(summary: Summary): LayoutElement {
    val arcs = if (summary.slices.isEmpty()) listOf(Arc(0f, 360f, "#2c2f31")) else ringArcs(summary.slices, gap = 11f)
    fun legend(slice: Slice) = Row.Builder()
        .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
        .addContent(pill(parseColor(slice.color), space(10f), 5f)).addContent(space(6f))
        .addContent(text("${shorten(slice.label)} ${formatEuro(slice.value)}", 13f)).build()
    return ring(
        arcs, 15f,
        pill(
            0,
            column(
                text(formatEuro(summary.spent), 30f, bold = true),
                text(summary.staleNote ?: summary.spentLabel, 14f, Palette.DIM),
                space(8f),
                *summary.slices.take(2).map(::legend).toTypedArray(),
            ),
            0f, width = dp(164f),
        ),
    )
}

/** Una tacca per giorno: se ne spegne una ogni giorno che passa, e in ritardo si accendono in rosa. */
internal const val DAY_MARKS = 31

internal fun salaryContent(summary: Summary): LayoutElement {
    val payday = summary.payday ?: return column(
        text("Stipendio", 22f, Palette.YELLOW, bold = true),
        pill(0, text("Scegli la data dal telefono", 14f, Palette.DIM, lines = 2), 0f, width = dp(150f)),
    )
    val color = if (payday.late) Palette.ROSE else Palette.YELLOW
    val step = 360f / DAY_MARKS
    val lit = if (payday.days == 0) DAY_MARKS else payday.days
    val marks = List(DAY_MARKS) {
        Arc(it * step + step * 0.3f, step * 0.4f, "#%06x".format((if (it < lit) color else Palette.TRACK) and 0xFFFFFF))
    }
    return ring(
        marks, 9f,
        column(
            text(payday.big, if (payday.days == 0) 46f else 60f, color, bold = true),
            text(payday.label, 17f, bold = true),
            space(4f),
            pill(0, text(summary.staleNote ?: payday.date, 13f, Palette.DIM, lines = 2), 0f, width = dp(150f)),
        ),
    )
}

internal fun curiosityContent(summary: Summary, today: LocalDate): LayoutElement {
    val curiosity = summary.curiosity ?: return column(
        text("Nessuna curiosità", 20f, bold = true),
        pill(0, text("Arriva con le prossime spese", 14f, Palette.DIM, lines = 2), 0f, width = dp(150f)),
    )
    val another = Clickable.Builder().setId("altra").setOnClick(
        ActionBuilders.LoadAction.Builder().setRequestState(
            StateBuilders.State.Builder()
                .addKeyToValueMapping(SKIPPED, DynamicDataValue.fromString("$today/${summary.skipped + 1}")).build(),
        ).build(),
    ).build()
    val color = parseColor(curiosity.colore)
    return column(
        pill(color, icon(curiosity.icon, 28f), 23f, dp(46f), dp(46f)),
        space(6f),
        pill(0, text(curiosity.frase, 18f, bold = true, lines = 3), 0f, width = dp(190f)),
        space(3f),
        pill(0, text(summary.staleNote ?: "${formatEuro(curiosity.importo)} ${curiosity.dove}", 13f, Palette.DIM, lines = 2), 0f, width = dp(176f)),
        space(6f),
        pill(color, icon("altra", 20f), 20f, dp(64f), dp(36f), click = another, label = "Un'altra curiosità")
            .takeIf { summary.moreCuriosities },
    )
}
