package io.github.infornographie.temperature

import io.github.infornographie.temperature.mesures.Measures
import io.github.infornographie.temperature.mesures.Period
import io.github.infornographie.temperature.mesures.PeriodReport
import io.github.infornographie.temperature.mesures.PeriodType
import io.github.infornographie.temperature.mesures.report
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

data class ScreenState(
    val dropboxAvailable: Boolean = false,
    val linked: Boolean = false,
    val refreshing: Boolean = false,
    val message: String? = null,
    val homeName: String? = null,
    /** Null tant que rien n'a été lu. */
    val measures: Measures? = null,
    val report: PeriodReport? = null,
    val zone: ZoneId = ZoneId.systemDefault(),
) {
    val hasPrevious: Boolean get() = dateOf(measures?.first)?.let { it < report!!.period.start } ?: false
    val hasNext: Boolean get() = dateOf(measures?.last)?.let { it >= report!!.period.end } ?: false

    /** Suit les nouvelles mesures si l'écran montrait déjà les dernières. */
    fun show(name: String?, measures: Measures, zone: ZoneId): ScreenState {
        val last = measures.last?.atZone(zone)?.toLocalDate() ?: return copy(homeName = name, measures = measures, report = null, zone = zone)
        val shown = report?.period
        val period = if (shown != null && hasNext) shown else Period.containing(shown?.type ?: PeriodType.DAY, last)
        return copy(homeName = name, measures = measures, zone = zone, report = report(measures, period, zone))
    }

    fun select(type: PeriodType): ScreenState {
        val last = dateOf(measures?.last) ?: return this
        return display(Period.containing(type, minOf(last, report!!.period.end.minusDays(1))))
    }

    fun move(steps: Long): ScreenState = report?.let { display(it.period.shift(steps)) } ?: this

    private fun display(period: Period) = copy(report = report(measures!!, period, zone))
    private fun dateOf(instant: Instant?): LocalDate? = instant?.atZone(zone)?.toLocalDate()
}
