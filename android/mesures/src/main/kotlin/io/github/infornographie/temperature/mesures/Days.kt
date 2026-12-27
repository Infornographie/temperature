package io.github.infornographie.temperature.mesures

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import kotlin.math.abs

/** Une journée placée selon sa météo [x], avec sa mesure [y]. */
data class DayPoint(val date: LocalDate, val x: Double, val y: Double)

/** Mesure moyenne des jours affichés, et celle des autres jours de météo semblable. */
data class Comparison(val actual: Double, val usual: Double, val days: Int)

/** Les jours d'une période parmi tous les autres. [comparison] est null sans assez de jours comparables. */
data class SimilarDays(val shown: List<DayPoint>, val others: List<DayPoint>) {
    val comparison: Comparison? = compare(shown, others)
}

/** Une journée complète. [heatHours] est null si le chauffage a été éteint : elle ne dit rien du besoin de chaleur. */
internal data class DailyRow(val date: LocalDate, val outdoorMean: Double, val outdoorMax: Double, val indoorMax: Double, val heatHours: Double?)

// Mêmes seuils que le programme PC (web/js/days.js et app.js).
private const val MIN_INDOOR = 44
private const val MIN_OUTDOOR = 20
private const val SIMILAR = 1.5
private const val MIN_SIMILAR_DAYS = 3
private const val HOT_DAY = 25.0

internal fun dailyRows(measures: Measures, zone: ZoneId): List<DailyRow> {
    fun day(at: Instant) = LocalDateTime.ofInstant(at, zone).toLocalDate()
    val outside = measures.outdoor.groupBy { day(it.at) }
    return measures.indoor.filter { it.temperature != null }.groupBy { day(it.at) }.mapNotNull { (date, rows) ->
        val sky = outside[date].orEmpty().mapNotNull { it.temperature }
        if (rows.size < MIN_INDOOR || sky.size < MIN_OUTDOOR) return@mapNotNull null
        DailyRow(
            date, sky.average(), sky.max(), rows.maxOf { it.temperature!! },
            if (rows.all { it.setpoint != null }) rows.sumOf { it.heatHours ?: 0.0 } else null,
        )
    }
}

/** Heures de chauffe selon le froid. Null si le chauffage n'a servi aucun jour complet de la période. */
internal fun similarWinter(days: List<DailyRow>, period: Period) =
    split(period, days.mapNotNull { day -> day.heatHours?.let { DayPoint(day.date, day.outdoorMean, it) } })

/** Maximum intérieur selon la chaleur dehors. Null si la période n'a pas eu de journée chaude. */
internal fun similarSummer(days: List<DailyRow>, period: Period) =
    split(period, days.filter { it.outdoorMax >= HOT_DAY }.map { DayPoint(it.date, it.outdoorMax, it.indoorMax) })

private fun split(period: Period, points: List<DayPoint>): SimilarDays? {
    val (shown, others) = points.partition { it.date >= period.start && it.date < period.end }
    return if (shown.isEmpty()) null else SimilarDays(shown, others)
}

private fun compare(shown: List<DayPoint>, others: List<DayPoint>): Comparison? {
    val pairs = shown.mapNotNull { day ->
        val similar = others.filter { abs(it.x - day.x) <= SIMILAR }
        if (similar.size < MIN_SIMILAR_DAYS) null else day.y to similar.map { it.y }.average()
    }
    if (pairs.isEmpty() || pairs.size * 2 < shown.size) return null
    return Comparison(pairs.map { it.first }.average(), pairs.map { it.second }.average(), pairs.size)
}