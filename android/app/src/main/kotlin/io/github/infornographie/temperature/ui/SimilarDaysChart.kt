package io.github.infornographie.temperature.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import io.github.infornographie.temperature.mesures.DayPoint
import io.github.infornographie.temperature.mesures.SimilarDays
import kotlin.math.abs

@Composable
fun SimilarWinterChart(days: SimilarDays) = SimilarDaysChart(
    days, "Chauffage à météo semblable", LocalMeasureColors.current.heat, "de chauffe par jour", "aussi froids",
    "Heures de chauffe selon la température moyenne dehors, en °C. Le soleil, la consigne et tes absences jouent aussi.", fromZero = true, ::duration,
)

@Composable
fun SimilarSummerChart(days: SimilarDays) = SimilarDaysChart(
    days, "Chaleur à météo semblable", LocalMeasureColors.current.indoor, "au plus chaud de la journée", "aussi chauds",
    "Maximum intérieur selon le maximum dehors, en °C. Plus bas que les points gris : tes protections font effet.", fromZero = false, ::degrees,
)

/** Un point par journée complète : la période affichée en couleur, les autres en gris. */
@Composable
private fun SimilarDaysChart(
    days: SimilarDays, title: String, color: Color, measure: String, likeness: String, scale: String, fromZero: Boolean, format: (Double?) -> String,
) {
    val points = days.shown + days.others
    val xAxis = ValueAxis.around(points.map { it.x }, fromZero = false, smallest = 2.0)
    val yAxis = ValueAxis.around(points.map { it.y }, fromZero, smallest = 1.0)
    val other = MaterialTheme.colorScheme.outline
    val surface = MaterialTheme.colorScheme.surfaceContainer
    Panel {
        PanelTitle(title)
        Text(
            days.comparison?.let {
                val gap = if (format(it.actual) == format(it.usual)) "autant" else "${format(abs(it.actual - it.usual))} de ${if (it.actual > it.usual) "plus" else "moins"}"
                "${format(it.actual)} $measure, contre ${format(it.usual)} les autres jours $likeness : $gap."
            } ?: "Pas assez d'autres jours comparables pour situer cette période.",
            style = MaterialTheme.typography.bodyMedium,
        )
        Legend(listOf("Période affichée" to color, "Autres jours" to other))
        // Chaque intervalle entre deux graduations est une tranche, repérée par sa valeur de départ.
        ChartFrame("$title. $scale", yAxis, xAxis.marks.dropLast(1).map(xAxis::label), centerMarks = false, onSelect = {}) { plot ->
            fun dot(point: DayPoint, fill: Color) {
                val center = Offset(plot.left + xAxis.share(point.x) * plot.width, plot.bottom - yAxis.share(point.y) * plot.height)
                drawCircle(surface, 5.dp.toPx(), center)
                drawCircle(fill, 4.dp.toPx(), center)
            }
            days.others.forEach { dot(it, other) }
            days.shown.forEach { dot(it, color) }
        }
        Note(scale)
    }
}