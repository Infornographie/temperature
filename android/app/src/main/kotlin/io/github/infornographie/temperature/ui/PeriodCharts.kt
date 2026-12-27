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

private const val HEAT_SHARE = 0.33f
private const val RAIN_SHARE = 0.22f

/** Températures, avec le chauffage qui monte du bas et la pluie qui tombe du haut. */
@Composable
fun MainChart(report: PeriodReport) {
    val colors = LocalMeasureColors.current
    val type = report.period.type
    val slots = report.period.fineSlots
    var selected by remember(report.period) { mutableStateOf<Int?>(null) }
    val series = listOf(
        LineSeries("Intérieur", colors.indoor, report.indoor),
        LineSeries("Extérieur", colors.outdoor, report.outdoor),
        LineSeries("Consigne", MaterialTheme.colorScheme.onSurfaceVariant, report.setpoint, dashed = true),
    ).filter { line -> line.values.any { it != null } }
    // À l'échelle d'une heure, les minutes parlent mieux que des fractions d'heure.
    val inMinutes = type == PeriodType.DAY || type == PeriodType.WEEK
    val heat = report.fineHeatHours.map { if (inMinutes) it?.times(60) else it }
    val hasHeat = heat.any { it != null && it > 0 }
    val hasRain = report.fineRain.any { it != null && it > 0 }
    fun axis(values: List<Double?>) = ValueAxis.around(values.filterNotNull(), fromZero = true, smallest = 1.0, steps = 2)
    val heatAxis = when (type) {
        PeriodType.DAY -> ValueAxis(0.0, 30.0, 15.0)
        PeriodType.WEEK -> ValueAxis(0.0, 60.0, 30.0)
        else -> axis(heat)
    }
    val bands = listOfNotNull(
        if (hasHeat) BarBand(colors.heat, heat, heatAxis, HEAT_SHARE, fromTop = false) else null,
        if (hasRain) BarBand(colors.rain, report.fineRain, axis(report.fineRain), RAIN_SHARE, fromTop = true) else null,
    )
    val units = listOfNotNull(
        if (hasHeat) "chauffage en ${if (inMinutes) "minutes" else "heures"}" else null,
        if (hasRain) "pluie en mm" else null,
    )
    fun entry(name: String, value: (Int) -> String) = selected?.let { "$name ${value(it)}" } ?: name
    Panel {
        PanelTitle("Températures, chauffage et pluie")
        Note(selected?.let { fineSlotName(type, slots[it]) }
            ?: ("En °C" + (if (units.isEmpty()) "" else ", à droite " + units.joinToString(" et ")) + ". Touche pour lire une valeur."))
        Legend(series.map { line -> entry(line.name) { degrees(line.values[it]) } to line.color } + listOfNotNull(
            if (hasHeat) entry("Chauffage") { duration(report.fineHeatHours[it]) } to colors.heat else null,
            if (hasRain) entry("Pluie") { millimetres(report.fineRain[it]) } to colors.rain else null,
        ))
        LineChart("Courbe des températures, avec le chauffage et la pluie", series, bands, slots.map { axisMark(type, it) }, selected) { selected = it }
    }
}

/** Un jour ou un mois, le graphique principal montre déjà ces totaux. */
@Composable
fun TotalCharts(report: PeriodReport) {
    if (report.period.type == PeriodType.DAY || report.period.type == PeriodType.MONTH) return
    val colors = LocalMeasureColors.current
    TotalChart(report, "Total de chauffage", "heures", colors.heat, report.heatHours, "Aucune chauffe") { duration(it) }
    TotalChart(report, "Total de pluie", "mm", colors.rain, report.rain, "Pas de pluie") { millimetres(it) }
}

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
