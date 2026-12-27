package io.github.infornographie.temperature.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

@Composable
fun BarChart(description: String, color: Color, values: List<Double?>, marks: List<String?>, selected: Int?, onSelect: (Int?) -> Unit) {
    val axis = ValueAxis.around(values.filterNotNull(), fromZero = true, smallest = 1.0)
    ChartFrame(description, axis, marks, centerMarks = true, onSelect) { plot -> drawBars(plot, axis, values, color, selected) }
}