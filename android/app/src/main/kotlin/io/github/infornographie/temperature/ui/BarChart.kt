package io.github.infornographie.temperature.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.unit.dp

private const val FADED = 0.4f

@Composable
fun BarChart(description: String, color: Color, values: List<Double?>, marks: List<String?>, selected: Int?, onSelect: (Int?) -> Unit) {
    val axis = ValueAxis.around(values.filterNotNull(), fromZero = true, smallest = 1.0)
    ChartFrame(description, axis, marks, centerMarks = true, onSelect) { plot ->
        val slot = plot.width / values.size
        val width = (slot - 2.dp.toPx()).coerceIn(1f, 28.dp.toPx())
        values.forEachIndexed { index, value ->
            if (value == null || value == 0.0) return@forEachIndexed
            val height = axis.share(value) * plot.height
            val left = plot.left + slot * index + (slot - width) / 2
            val radius = CornerRadius(minOf(4.dp.toPx(), width / 2, height))
            val bar = Path().apply {
                addRoundRect(RoundRect(Rect(left, plot.bottom - height, left + width, plot.bottom), topLeft = radius, topRight = radius))
            }
            drawPath(bar, color, alpha = if (selected == null || selected == index) 1f else FADED)
        }
    }
}
