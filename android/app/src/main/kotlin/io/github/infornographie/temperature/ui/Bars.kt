package io.github.infornographie.temperature.ui

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.unit.dp

private const val FADED = 0.4f

/** Barres d'une série dans [area], posées en bas ou, avec [fromTop], suspendues en haut. */
fun DrawScope.drawBars(area: Rect, axis: ValueAxis, values: List<Double?>, color: Color, selected: Int?, fromTop: Boolean = false) {
    val slot = area.width / values.size
    val width = (slot - minOf(2.dp.toPx(), slot * 0.2f)).coerceIn(1f, 28.dp.toPx())
    values.forEachIndexed { index, value ->
        if (value == null || value == 0.0) return@forEachIndexed
        val height = axis.share(value) * area.height
        val left = area.left + slot * index + (slot - width) / 2
        val round = CornerRadius(minOf(4.dp.toPx(), width / 2, height))
        val bar = if (fromTop) {
            RoundRect(Rect(left, area.top, left + width, area.top + height), bottomLeft = round, bottomRight = round)
        } else {
            RoundRect(Rect(left, area.bottom - height, left + width, area.bottom), topLeft = round, topRight = round)
        }
        drawPath(Path().apply { addRoundRect(bar) }, color, alpha = if (selected == null || selected == index) 1f else FADED)
    }
}