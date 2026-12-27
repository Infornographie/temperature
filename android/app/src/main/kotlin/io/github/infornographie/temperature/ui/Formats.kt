package io.github.infornographie.temperature.ui

import io.github.infornographie.temperature.mesures.Period
import io.github.infornographie.temperature.mesures.PeriodType
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

private fun formatter(pattern: String) = DateTimeFormatter.ofPattern(pattern, Locale.FRENCH)

private val TIME = formatter("HH:mm")
private val SHORT_DAY = formatter("EEE d MMM")
private val LONG_DAY = formatter("EEEE d MMMM")
private val FULL_DAY = formatter("d MMMM yyyy")
private val MONTH = formatter("MMMM yyyy")
private val WEEKDAY = formatter("EEE")
private val MONTH_INITIAL = formatter("MMMMM")

private const val NOTHING = "–"

fun number(value: Double, digits: Int = 1): String = String.format(Locale.FRENCH, "%.${digits}f", value)
fun degrees(value: Double?) = if (value == null) NOTHING else "${number(value)} °C"
fun millimetres(value: Double?) = if (value == null) NOTHING else "${number(value)} mm"

fun duration(hours: Double?): String {
    if (hours == null) return NOTHING
    val minutes = (hours * 60).roundToInt()
    return when {
        minutes < 60 -> "$minutes min"
        minutes < 24 * 60 -> "${minutes / 60} h ${"%02d".format(minutes % 60)}"
        else -> "${hours.roundToInt()} h"
    }
}

fun moment(date: LocalDateTime) = "${date.format(SHORT_DAY)} à ${date.format(TIME)}"
fun fullDay(date: LocalDateTime): String = date.format(FULL_DAY)

fun periodName(period: Period): String = when (period.type) {
    PeriodType.DAY -> period.start.format(LONG_DAY)
    PeriodType.WEEK -> "${period.start.format(SHORT_DAY)} au ${period.end.minusDays(1).format(SHORT_DAY)}"
    PeriodType.MONTH -> period.start.format(MONTH)
    PeriodType.YEAR -> period.start.year.toString()
}.replaceFirstChar { it.titlecase(Locale.FRENCH) }

fun typeName(type: PeriodType) = when (type) {
    PeriodType.DAY -> "Jour"
    PeriodType.WEEK -> "Semaine"
    PeriodType.MONTH -> "Mois"
    PeriodType.YEAR -> "Année"
}

/** Explique à quoi se rapportent les lignes « avant » des chiffres clés. */
fun comparisonNote(type: PeriodType, running: Boolean): String {
    val previous = when (type) {
        PeriodType.DAY -> "la veille"
        PeriodType.WEEK -> "la semaine précédente"
        PeriodType.MONTH -> "le mois précédent"
        PeriodType.YEAR -> "l'année précédente"
    }
    return "Avant : $previous" + if (running) ", au même stade." else "."
}

/** Nom d'une tranche de courbe touchée du doigt. */
fun fineSlotName(type: PeriodType, slot: LocalDateTime): String = when (type) {
    PeriodType.DAY -> slot.format(TIME)
    PeriodType.WEEK -> moment(slot)
    PeriodType.MONTH, PeriodType.YEAR -> slot.format(LONG_DAY)
}

/** Nom d'une barre touchée du doigt. */
fun coarseSlotName(type: PeriodType, slot: LocalDateTime): String = when (type) {
    PeriodType.DAY -> "${slot.hour} h à ${slot.hour + 1} h"
    PeriodType.WEEK, PeriodType.MONTH -> slot.format(LONG_DAY)
    PeriodType.YEAR -> slot.format(MONTH)
}

fun coarseSlotUnit(type: PeriodType) = when (type) {
    PeriodType.DAY -> "par heure"
    PeriodType.WEEK, PeriodType.MONTH -> "par jour"
    PeriodType.YEAR -> "par mois"
}

/** Repère sous l'axe horizontal, null pour une tranche qui n'en porte pas. */
fun axisMark(type: PeriodType, slot: LocalDateTime): String? = when (type) {
    PeriodType.DAY -> if (slot.minute == 0 && slot.hour % 6 == 0) "${slot.hour} h" else null
    PeriodType.WEEK -> if (slot.hour == 0) slot.format(WEEKDAY) else null
    PeriodType.MONTH -> if (slot.dayOfMonth == 1 || slot.dayOfMonth % 5 == 0) slot.dayOfMonth.toString() else null
    PeriodType.YEAR -> if (slot.dayOfMonth == 1) slot.format(MONTH_INITIAL) else null
}
