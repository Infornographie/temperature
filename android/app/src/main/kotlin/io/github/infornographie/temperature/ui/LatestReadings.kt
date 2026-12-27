package io.github.infornographie.temperature.ui

import androidx.compose.runtime.Composable
import io.github.infornographie.temperature.mesures.Measures
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId

/** Les derniers relevés connus, avec leur heure : le PC peut être éteint depuis un moment. */
@Composable
fun LatestReadings(measures: Measures, zone: ZoneId) {
    val colors = LocalMeasureColors.current
    val indoor = measures.indoor.lastOrNull { it.temperature != null }
    val outdoor = measures.outdoor.lastOrNull { it.temperature != null }
    fun time(at: Instant?) = at?.let { moment(LocalDateTime.ofInstant(it, zone)) }
    FigureRow {
        Figure("Intérieur", colors.indoor, degrees(indoor?.temperature), time(indoor?.at), indoor?.setpoint?.let { "consigne ${degrees(it)}" })
        Figure("Extérieur", colors.outdoor, degrees(outdoor?.temperature), time(outdoor?.at))
    }
}
