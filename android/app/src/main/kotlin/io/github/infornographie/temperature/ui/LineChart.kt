package io.github.infornographie.temperature.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp

class LineSeries(val name: String, val color: Color, val values: List<Double?>, val dashed: Boolean = false)

/** La météo est horaire et le jour découpé en demi-heures : une tranche vide isolée ne coupe pas la courbe. */
private const val MAX_STEP = 2

/** Courbes, avec des bandes de barres derrière elles. */
@Composable
fun LineChart(description: String, series: List<LineSeries>, bands: List<BarBand>, marks: List<String?>, selected: Int?, onSelect: (Int?) -> Unit) {
    val axis = ValueAxis.around(series.flatMap { it.values.filterNotNull() }, fromZero = false, smallest = 2.0)
    val cursor = MaterialTheme.colorScheme.outline
    val surface = MaterialTheme.colorScheme.surfaceContainer
    ChartFrame(description, axis, marks, centerMarks = false, onSelect, height = 260.dp, bands = bands) { plot ->
        for (band in bands) drawBars(band.area(plot), band.axis, band.values, band.color, selected, band.fromTop)
        fun place(index: Int, value: Double) = pointAt(plot, axis, marks.size, index, value)
        if (selected != null) {
            val x = place(selected, axis.min).x
            drawLine(cursor, Offset(x, plot.top), Offset(x, plot.bottom), 1.dp.toPx())
        }
        for (line in series) {
            val points = line.values.withIndex().filter { it.value != null }
            val path = Path()
            points.forEachIndexed { i, (index, value) ->
                val point = place(index, value!!)
                val joined = i > 0 && index - points[i - 1].index <= MAX_STEP
                val followed = i < points.lastIndex && points[i + 1].index - index <= MAX_STEP
                if (joined) path.lineTo(point.x, point.y) else path.moveTo(point.x, point.y)
                if (!joined && !followed) drawCircle(line.color, 2.dp.toPx(), point)
            }
            val dashes = if (line.dashed) PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 4.dp.toPx())) else null
            val width = if (line.dashed) 1.5.dp else 2.dp
            drawPath(path, line.color, style = Stroke(width.toPx(), cap = StrokeCap.Butt, join = StrokeJoin.Round, pathEffect = dashes))
        }
        if (selected != null) for (line in series) {
            val value = line.values[selected] ?: continue
            drawCircle(surface, 6.dp.toPx(), place(selected, value))
            drawCircle(line.color, 4.dp.toPx(), place(selected, value))
        }
    }
}

private fun pointAt(plot: Rect, axis: ValueAxis, count: Int, index: Int, value: Double) =
    Offset(plot.left + plot.width * (index + 0.5f) / count, plot.bottom - axis.share(value) * plot.height)
