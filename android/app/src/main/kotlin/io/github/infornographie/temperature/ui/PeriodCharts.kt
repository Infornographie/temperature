package io.github.infornographie.temperature.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import io.github.infornographie.temperature.mesures.PeriodReport
import io.github.infornographie.temperature.mesures.PeriodType

@Composable
fun TemperatureChart(report: PeriodReport) {
    val colors = LocalMeasureColors.current
    val type = report.period.type
    val slots = report.period.fineSlots
    var selected by remember(report.period) { mutableStateOf<Int?>(null) }
    val series = listOf(
        LineSeries("Intérieur", colors.indoor, report.indoor),
        LineSeries("Extérieur", colors.outdoor, report.outdoor),
        LineSeries("Consigne", MaterialTheme.colorScheme.onSurfaceVariant, report.setpoint, dashed = true),
    )
    Panel {
        PanelTitle("Températures")
        Note(selected?.let { fineSlotName(type, slots[it]) } ?: "En °C. Touche la courbe pour lire une valeur.")
        Legend(series.map { line -> (selected?.let { "${line.name} ${degrees(line.values[it])}" } ?: line.name) to line.color })
        LineChart("Courbe des températures intérieure, extérieure et de consigne", series, slots.map { axisMark(type, it) }, selected) { selected = it }
    }
}

@Composable
fun HeatChart(report: PeriodReport) {
    // À l'échelle d'une heure, les minutes parlent mieux que des fractions d'heure.
    val inMinutes = report.period.type == PeriodType.DAY
    TotalChart(
        report, "Chauffage", if (inMinutes) "minutes" else "heures", LocalMeasureColors.current.heat,
        if (inMinutes) report.heatHours.map { it?.times(60) } else report.heatHours,
        "Aucune chauffe",
    ) { duration(if (inMinutes) it / 60 else it) }
}

@Composable
fun RainChart(report: PeriodReport) =
    TotalChart(report, "Pluie", "mm", LocalMeasureColors.current.rain, report.rain, "Pas de pluie") { millimetres(it) }

@Composable
private fun TotalChart(
    report: PeriodReport, title: String, unit: String, color: Color, values: List<Double?>, nothing: String, format: (Double) -> String,
) {
    val type = report.period.type
    val slots = report.period.coarseSlots
    var selected by remember(report.period) { mutableStateOf<Int?>(null) }
    val scale = "En $unit ${coarseSlotUnit(type)}"
    Panel {
        PanelTitle(title)
        when {
            values.all { it == null } -> Note("Pas de mesure sur cette période.")
            values.all { it == null || it == 0.0 } -> Note("$nothing sur cette période.")
            else -> {
                Note(selected?.let { "${coarseSlotName(type, slots[it])} : ${values[it]?.let(format) ?: "pas de mesure"}" } ?: scale)
                BarChart("$title. $scale", color, values, slots.map { axisMark(type, it) }, selected) { selected = it }
            }
        }
    }
}
