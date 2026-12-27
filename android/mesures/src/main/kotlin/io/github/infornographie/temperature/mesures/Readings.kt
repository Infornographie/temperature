package io.github.infornographie.temperature.mesures

import java.time.Instant

/** Un relevé Netatmo : une demi-heure, qui commence à [at]. Une valeur absente vaut null, jamais zéro. */
data class IndoorReading(val at: Instant, val temperature: Double?, val setpoint: Double?, val heatShare: Double?) {
    /** Heures de chauffe pendant cette demi-heure. */
    val heatHours: Double? get() = heatShare?.times(HOURS)

    companion object {
        const val HOURS = 0.5
    }
}

/** Un relevé Météo-France. [rain] est tombée pendant l'heure qui se termine à [at]. */
data class OutdoorReading(val at: Instant, val temperature: Double?, val rain: Double?)

data class Measures(val indoor: List<IndoorReading>, val outdoor: List<OutdoorReading>) {
    val first: Instant? get() = listOfNotNull(indoor.firstOrNull()?.at, outdoor.firstOrNull()?.at).minOrNull()
    val last: Instant? get() = listOfNotNull(indoor.lastOrNull()?.at, outdoor.lastOrNull()?.at).maxOrNull()

    fun between(start: Instant, end: Instant) = Measures(
        indoor.filter { it.at >= start && it.at < end },
        outdoor.filter { it.at >= start && it.at < end },
    )
}
