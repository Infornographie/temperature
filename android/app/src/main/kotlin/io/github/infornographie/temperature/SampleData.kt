package io.github.infornographie.temperature

import io.github.infornographie.temperature.mesures.BackupFormat
import io.github.infornographie.temperature.mesures.Measures
import java.time.Instant
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

private const val DAYS = 400L
private const val HALF_HOUR = 1800L

/** Logement imaginaire, au format de la sauvegarde : de quoi essayer l'appli sans compte Dropbox. */
fun sampleMeasures(now: Instant): Measures {
    val end = now.truncatedTo(ChronoUnit.HOURS).epochSecond
    val times = end - DAYS * 86400..end step HALF_HOUR
    var indoor = 20.0
    val inside = times.map { time ->
        val setpoint = setpoint(time)
        val heatShare = min(1.0, max(0.0, (setpoint + 0.3 - indoor) * 1.2))
        indoor += (outdoor(time) + 2 - indoor) * 0.012 + heatShare * 0.55
        val on = (heatShare * 600).toInt()
        """"$time":{"t_int":${tenth(indoor)},"sp_temp":$setpoint,"boiler_on":$on,"boiler_off":${600 - on}}"""
    }
    val outside = times.filter { it % 3600 == 0L }.map { time -> """"$time":{"t_ext":${tenth(outdoor(time))},"rr1":${tenth(rain(time))}}""" }
    return BackupFormat.measures(listOf(file(inside)), listOf(file(outside)))
}

private fun file(points: List<String>) = points.joinToString(",", """{"format":1,"points":{""", "}}")
private fun tenth(value: Double) = Math.round(value * 10) / 10.0
private fun hour(time: Long) = time % 86400 / 3600.0

private fun outdoor(time: Long): Double {
    val yearShare = Instant.ofEpochSecond(time).atOffset(ZoneOffset.UTC).dayOfYear / 365.0
    val days = time / 86400.0
    return 13 - 9 * cos(2 * PI * (yearShare - 0.05)) - 4 * cos(2 * PI * (hour(time) - 3) / 24) + 2.5 * sin(days / 1.7) + 1.5 * sin(days / 4.3)
}

private fun setpoint(time: Long): Double {
    val month = Instant.ofEpochSecond(time).atOffset(ZoneOffset.UTC).monthValue
    val home = hour(time) in 5.0..8.0 || hour(time) in 16.0..21.0
    return if (month in 5..9) 12.0 else if (home) 20.0 else 17.0
}

private fun rain(time: Long) = max(0.0, sin(time / 86400.0 * 1.3) + sin(time / 86400.0 * 0.37) - 1.1) * max(0.0, sin(time / 9000.0)) * 3
