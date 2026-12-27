package io.github.infornographie.temperature.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import io.github.infornographie.temperature.mesures.HOT
import io.github.infornographie.temperature.mesures.PeriodReport
import io.github.infornographie.temperature.mesures.PeriodType
import io.github.infornographie.temperature.mesures.VERY_HOT

@Composable
fun PeriodFigures(report: PeriodReport) {
    val colors = LocalMeasureColors.current
    val (now, before) = report.summary to report.previous
    val type = report.period.type
    fun compared(value: String?) = value?.let { "avant : $it" }
    fun range(low: Double?, high: Double?) = if (low == null || high == null) null else "de ${number(low)} à ${degrees(high)}"
    // Sur un seul jour, la moyenne par jour répète le total.
    val perDay = now.heatHoursPerDay?.takeIf { type != PeriodType.DAY }?.let { "${duration(it)} par jour" }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        FigureRow {
            Figure("Intérieur moyen", colors.indoor, degrees(now.indoorMean), range(now.indoorMin, now.indoorMax),
                compared(before?.indoorMean?.let(::degrees)))
            Figure("Extérieur moyen", colors.outdoor, degrees(now.outdoorMean), range(now.outdoorMin, now.outdoorMax),
                compared(before?.outdoorMean?.let(::degrees)))
        }
        FigureRow {
            Figure("Chauffage", colors.heat, duration(now.heatHours), perDay,
                compared(before?.heatHoursPerDay?.let { if (type == PeriodType.DAY) duration(before.heatHours) else "${duration(it)} par jour" }))
            Figure("Pluie", colors.rain, millimetres(now.rain), compared(before?.rain?.let(::millimetres)))
        }
        if (now.hotHours > 0) FigureRow {
            Figure("Au-dessus de $HOT °C", colors.indoor, duration(now.hotHours), "dont ${duration(now.veryHotHours)} au-dessus de $VERY_HOT °C",
                compared(before?.hotHours?.let(::duration)))
        }
        if (before != null) Note(comparisonNote(type, report.running))
    }
}
