package io.github.infornographie.temperature.mesures

import java.time.Duration
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId

/** Tout ce que l'écran montre pour une période. Une tranche sans mesure vaut null. */
data class PeriodReport(
    val period: Period,
    val indoor: List<Double?>,
    val outdoor: List<Double?>,
    val setpoint: List<Double?>,
    /** Chauffage et pluie par tranche fine, à lire avec les courbes. */
    val fineHeatHours: List<Double?>,
    val fineRain: List<Double?>,
    /** Leurs totaux par tranche large. */
    val heatHours: List<Double?>,
    val rain: List<Double?>,
    val summary: Summary,
    /** Vrai si les dernières mesures tombent dans la période : elle n'est pas finie. */
    val running: Boolean,
    /** Résumé de la période d'avant, arrêtée au même stade. Null si elle n'a pas été mesurée en entier. */
    val previous: Summary?,
    val similarWinter: SimilarDays?,
    val similarSummer: SimilarDays?,
)

fun report(measures: Measures, period: Period, zone: ZoneId): PeriodReport {
    val inside = measures.between(period.startsAt(zone), period.endsAt(zone))
    val fine = Slicer(period, period.type.fine, zone)
    val age = measures.last?.takeIf { it >= period.startsAt(zone) && it < period.endsAt(zone) }?.let { Duration.between(period.startsAt(zone), it) }
    val coarse = Slicer(period, period.type.coarse, zone)
    fun heat(slicer: Slicer) = slicer.slice(inside.indoor, { it.at }, { it.heatHours }) { it.sum() }
    // La pluie datée de 15 h est tombée entre 14 h et 15 h.
    fun rain(slicer: Slicer) = slicer.slice(inside.outdoor, { it.at.minusSeconds(1) }, { it.rain }) { it.sum() }
    val days = dailyRows(measures, zone)
    return PeriodReport(
        period = period,
        indoor = fine.slice(inside.indoor, { it.at }, { it.temperature }) { it.average() },
        outdoor = fine.slice(inside.outdoor, { it.at }, { it.temperature }) { it.average() },
        setpoint = fine.slice(inside.indoor, { it.at }, { it.setpoint }) { it.average() },
        fineHeatHours = heat(fine),
        fineRain = rain(fine),
        heatHours = heat(coarse),
        rain = rain(coarse),
        summary = summarize(inside),
        running = age != null,
        previous = previousMeasures(measures, period, age, zone)?.let(::summarize),
        similarWinter = similarWinter(days, period),
        similarSummer = similarSummer(days, period),
    )
}

private fun previousMeasures(measures: Measures, period: Period, age: Duration?, zone: ZoneId): Measures? {
    val before = period.shift(-1)
    val start = before.startsAt(zone)
    val first = measures.first
    if (first == null || first > start) return null
    val sameAge = age?.let { start + it.plusSeconds(1) }
    return measures.between(start, listOfNotNull(before.endsAt(zone), sameAge).min())
}

private class Slicer(period: Period, private val slot: Slot, private val zone: ZoneId) {
    private val start = period.start.atStartOfDay()
    private val count = slot.index(start, period.end.atStartOfDay())

    fun <T> slice(rows: List<T>, at: (T) -> Instant, value: (T) -> Double?, merge: (List<Double>) -> Double): List<Double?> {
        val slots = List(count) { mutableListOf<Double>() }
        for (row in rows) {
            val index = slot.index(start, LocalDateTime.ofInstant(at(row), zone)).coerceIn(0, count - 1)
            value(row)?.let(slots[index]::add)
        }
        return slots.map { if (it.isEmpty()) null else merge(it) }
    }
}
