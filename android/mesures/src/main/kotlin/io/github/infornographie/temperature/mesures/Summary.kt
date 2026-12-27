package io.github.infornographie.temperature.mesures

data class Summary(
    val indoorMean: Double?,
    val outdoorMean: Double?,
    val heatHours: Double?,
    /** Rapportées aux jours réellement mesurés, pour comparer un mois entier et un mois en cours. */
    val heatHoursPerDay: Double?,
    val rain: Double?,
    val indoorMin: Double?,
    val indoorMax: Double?,
    val outdoorMin: Double?,
    val outdoorMax: Double?,
    /** Heures passées au-dessus de [HOT] et de [VERY_HOT] à l'intérieur. */
    val hotHours: Double,
    val veryHotHours: Double,
)

const val HOT = 26
const val VERY_HOT = 28

fun summarize(measures: Measures): Summary {
    val (indoor, outdoor) = measures
    val heat = indoor.mapNotNull { it.heatHours }
    val inside = indoor.mapNotNull { it.temperature }
    val outside = outdoor.mapNotNull { it.temperature }
    return Summary(
        indoorMean = inside.averageOrNull(),
        outdoorMean = outside.averageOrNull(),
        heatHours = heat.ifEmpty { null }?.sum(),
        heatHoursPerDay = heat.ifEmpty { null }?.let { it.sum() / (it.size * IndoorReading.HOURS / 24) },
        rain = outdoor.mapNotNull { it.rain }.ifEmpty { null }?.sum(),
        indoorMin = inside.minOrNull(),
        indoorMax = inside.maxOrNull(),
        outdoorMin = outside.minOrNull(),
        outdoorMax = outside.maxOrNull(),
        hotHours = inside.count { it > HOT } * IndoorReading.HOURS,
        veryHotHours = inside.count { it > VERY_HOT } * IndoorReading.HOURS,
    )
}

private fun List<Double>.averageOrNull(): Double? = if (isEmpty()) null else average()
