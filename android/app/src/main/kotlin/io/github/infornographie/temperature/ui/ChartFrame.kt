package io.github.infornographie.temperature.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val LEFT = 34.dp
private val RIGHT = 26.dp
private val BOTTOM = 20.dp
private val TOP = 8.dp

/** Bande de barres qui occupe une part de la hauteur, en bas ou suspendue en haut, avec ses graduations à droite. */
class BarBand(val color: Color, val values: List<Double?>, val axis: ValueAxis, private val share: Float, val fromTop: Boolean) {
    fun area(plot: Rect): Rect {
        val height = plot.height * share
        return if (fromTop) plot.copy(bottom = plot.top + height) else plot.copy(top = plot.bottom - height)
    }
}

/**
 * Cadre commun aux graphiques : graduations, repères horizontaux et sélection au doigt.
 * [marks] donne un texte par tranche, null pour une tranche sans repère.
 */
@Composable
fun ChartFrame(
    description: String,
    axis: ValueAxis,
    marks: List<String?>,
    centerMarks: Boolean,
    onSelect: (Int?) -> Unit,
    height: Dp = 190.dp,
    bands: List<BarBand> = emptyList(),
    draw: DrawScope.(plot: Rect) -> Unit,
) {
    val measurer = rememberTextMeasurer()
    val grid = MaterialTheme.colorScheme.outlineVariant
    val text = MaterialTheme.typography.labelSmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 11.sp)
    val count = marks.size
    val select by rememberUpdatedState(onSelect)
    val right = if (bands.isEmpty()) 0.dp else RIGHT
    val touch = Modifier
        .pointerInput(count, right) { detectTapGestures { select(slotAt(it.x, size.width - right.toPx(), LEFT.toPx(), count)) } }
        .pointerInput(count, right) {
            detectHorizontalDragGestures { change, _ -> select(slotAt(change.position.x, size.width - right.toPx(), LEFT.toPx(), count)) }
        }

    Canvas(Modifier.fillMaxWidth().height(height).semantics { contentDescription = description }.then(touch)) {
        val plot = Rect(LEFT.toPx(), TOP.toPx(), size.width - right.toPx(), size.height - BOTTOM.toPx())
        fun label(value: String, place: (width: Int, height: Int) -> Offset) {
            val layout = measurer.measure(value, text)
            drawText(layout, topLeft = place(layout.size.width, layout.size.height))
        }
        for (mark in axis.marks) {
            val y = plot.bottom - axis.share(mark) * plot.height
            drawLine(grid, Offset(plot.left, y), Offset(plot.right, y), 1.dp.toPx())
            label(axis.label(mark)) { w, h -> Offset(plot.left - w - 6.dp.toPx(), y - h / 2) }
        }
        for (band in bands) {
            val area = band.area(plot)
            for (mark in band.axis.marks) {
                val offset = band.axis.share(mark) * area.height
                val y = if (band.fromTop) area.top + offset else area.bottom - offset
                label(band.axis.label(mark)) { _, h -> Offset(plot.right + 6.dp.toPx(), y - h / 2) }
            }
        }
        marks.forEachIndexed { index, mark ->
            if (mark == null) return@forEachIndexed
            val x = plot.left + plot.width * (index + if (centerMarks) 0.5f else 0f) / count
            label(mark) { w, h ->
                Offset((if (centerMarks) x - w / 2 else x).coerceAtMost(size.width - w), size.height - h)
            }
        }
        draw(plot)
    }
}

private fun slotAt(x: Float, end: Float, left: Float, count: Int): Int? =
    if (x < left) null else ((x - left) / (end - left) * count).toInt().coerceIn(0, count - 1)
