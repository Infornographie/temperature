package io.github.infornographie.temperature.mesures

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters

/**
 * Les tranches suivent l'heure affichée par l'horloge : un jour en compte toujours autant, même au changement d'heure.
 * [fine] sert aux courbes, [coarse] aux barres (chauffe et pluie), qui s'additionnent.
 */
enum class PeriodType(internal val length: ChronoUnit, internal val fine: Slot, internal val coarse: Slot) {
    DAY(ChronoUnit.DAYS, Slot.HALF_HOUR, Slot.HOUR),
    WEEK(ChronoUnit.WEEKS, Slot.HOUR, Slot.DAY),
    MONTH(ChronoUnit.MONTHS, Slot.DAY, Slot.DAY),
    YEAR(ChronoUnit.YEARS, Slot.DAY, Slot.MONTH),
}

internal enum class Slot(private val unit: ChronoUnit, private val size: Long) {
    HALF_HOUR(ChronoUnit.MINUTES, 30),
    HOUR(ChronoUnit.HOURS, 1),
    DAY(ChronoUnit.DAYS, 1),
    MONTH(ChronoUnit.MONTHS, 1);

    fun index(start: LocalDateTime, date: LocalDateTime) = (unit.between(start, date) / size).toInt()
    fun startOf(start: LocalDateTime, index: Int): LocalDateTime = start.plus(index * size, unit)
}

data class Period(val type: PeriodType, val start: LocalDate) {
    val end: LocalDate get() = start.plus(1, type.length)

    fun shift(steps: Long) = Period(type, start.plus(steps, type.length))
    fun startsAt(zone: ZoneId): Instant = start.atStartOfDay(zone).toInstant()
    fun endsAt(zone: ZoneId): Instant = end.atStartOfDay(zone).toInstant()

    /** Date et heure de début de chaque tranche. */
    val fineSlots: List<LocalDateTime> get() = slots(type.fine)
    val coarseSlots: List<LocalDateTime> get() = slots(type.coarse)

    private fun slots(slot: Slot): List<LocalDateTime> {
        val from = start.atStartOfDay()
        return List(slot.index(from, end.atStartOfDay())) { slot.startOf(from, it) }
    }

    companion object {
        fun containing(type: PeriodType, date: LocalDate) = Period(
            type,
            when (type) {
                PeriodType.DAY -> date
                PeriodType.WEEK -> date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                PeriodType.MONTH -> date.withDayOfMonth(1)
                PeriodType.YEAR -> date.withDayOfYear(1)
            },
        )
    }
}
