package it.gestionestipendio.watch

import androidx.concurrent.futures.CallbackToFutureAdapter
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.ModifiersBuilders.Clickable
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.protolayout.material3.MaterialScope
import androidx.wear.protolayout.material3.Typography
import androidx.wear.protolayout.material3.materialScope
import androidx.wear.protolayout.material3.primaryLayout
import androidx.wear.protolayout.material3.text
import androidx.wear.protolayout.material3.textEdgeButton
import androidx.wear.protolayout.types.layoutString
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.ListenableFuture
import java.time.LocalDate
import kotlin.concurrent.thread

const val EXTRA_ADD = "aggiungi"

class BudgetTileService : TileService() {
    override fun onTileRequest(request: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> = future {
        val summary = repository.snapshot()?.let { Summary(it, LocalDate.now()) }
        val layout = materialScope(this, request.deviceConfiguration) { budgetLayout(summary, packageName) }
        TileBuilders.Tile.Builder()
            .setResourcesVersion("1")
            .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(layout))
            // A mezzanotte cambiano i giorni che restano
            .setFreshnessIntervalMillis(60 * 60 * 1000L)
            .build()
    }

    override fun onTileResourcesRequest(request: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        future { ResourceBuilders.Resources.Builder().setVersion("1").build() }

    private fun <T : Any> future(block: () -> T): ListenableFuture<T> = CallbackToFutureAdapter.getFuture { completer ->
        thread { runCatching(block).onSuccess(completer::set).onFailure(completer::setException) }
        "tile"
    }
}

private fun open(packageName: String, add: Boolean): Clickable {
    val activity = ActionBuilders.AndroidActivity.Builder()
        .setPackageName(packageName)
        .setClassName(MainActivity::class.java.name)
        .addKeyToExtraMapping(EXTRA_ADD, ActionBuilders.booleanExtra(add))
        .build()
    return Clickable.Builder()
        .setId(if (add) "aggiungi" else "apri")
        .setOnClick(ActionBuilders.LaunchAction.Builder().setAndroidActivity(activity).build())
        .build()
}

internal fun MaterialScope.budgetLayout(summary: Summary?, packageName: String): LayoutElement {
    val amount = summary?.principale
    return primaryLayout(
        onClick = open(packageName, add = false),
        titleSlot = { text((if (amount == null) "Stipendio" else "Puoi spendere").layoutString) },
        mainSlot = {
            text(
                (amount?.let(::formatEuro) ?: if (summary == null) "Apri l'app" else formatEuro(summary.saldo)).layoutString,
                typography = if (amount == null && summary == null) Typography.TITLE_MEDIUM else Typography.NUMERAL_SMALL,
                color = if (summary?.negativo == true) colorScheme.error else colorScheme.primary,
            )
        },
        labelForBottomSlot = {
            text((if (amount != null) summary.unita else if (summary != null) "di saldo" else "per collegare Google").layoutString)
        },
        bottomSlot = {
            textEdgeButton(onClick = open(packageName, add = summary != null)) {
                text((if (summary == null) "Apri" else "Spesa").layoutString)
            }
        },
    )
}
