package io.github.infornographie.temperature.mesures

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

private val PARIS = ZoneId.of("Europe/Paris")

private fun at(text: String) = LocalDateTime.parse(text).atZone(PARIS).toEpochSecond()
private fun file(vararg points: Pair<String, String>) =
    points.joinToString(",", """{"format":1,"points":{""", "}}") { (time, point) -> "\"${at(time)}\":$point" }

private fun inside(temperature: Double, on: Int = 0) = """{"t_int":$temperature,"sp_temp":19,"boiler_on":$on,"boiler_off":${600 - on}}"""
private fun outside(temperature: Double, rain: Double = 0.0) = """{"t_ext":$temperature,"rr1":$rain}"""

class MeasuresTest {
    @Test
    fun `les fichiers de plusieurs mois se suivent dans l'ordre`() {
        val measures = BackupFormat.measures(
            listOf(file("2026-12-01T10:00" to inside(20.0)), file("2026-11-30T10:00" to inside(19.0))), emptyList())
        assertEquals(listOf(19.0, 20.0), measures.indoor.map { it.temperature })
    }

    @Test
    fun `une valeur nulle ou absente n'est pas un zéro, un champ inconnu est ignoré`() {
        val measures = BackupFormat.measures(
            listOf(file("2026-12-01T10:00" to """{"t_int":null,"humidite":40}""")), listOf(file("2026-12-01T10:00" to "{}")))
        assertNull(measures.indoor.single().temperature)
        assertNull(measures.indoor.single().heatShare)
        assertNull(summarize(measures).rain)
        assertNull(summarize(measures).heatHours)
    }

    @Test
    fun `un format plus récent est refusé clairement`() {
        assertThrows(IllegalArgumentException::class.java) { BackupFormat.measures(listOf("""{"format":2,"points":{}}"""), emptyList()) }
    }

    @Test
    fun `le nom du logement se lit dans son fichier`() {
        assertEquals("Logement", BackupFormat.homeName("""{"format":1,"home_name":"Logement","latitude":0,"longitude":0}"""))
    }

    @Test
    fun `une demi-heure de chauffe à moitié compte un quart d'heure`() {
        val measures = BackupFormat.measures(
            listOf(file("2026-12-01T06:00" to inside(18.0, on = 300), "2026-12-01T06:30" to inside(18.0, on = 600))), emptyList())
        val summary = summarize(measures)
        assertEquals(0.75, summary.heatHours!!, 1e-9)
        assertEquals(18.0, summary.heatHoursPerDay!!, 1e-9)
    }

    @Test
    fun `la pluie de minuit appartient à la veille dans le graphique`() {
        val measures = BackupFormat.measures(emptyList(), listOf(file("2026-12-01T01:00" to outside(5.0, 1.4), "2026-12-01T15:00" to outside(5.0, 0.2))))
        val rain = report(measures, Period(PeriodType.DAY, LocalDate.of(2026, 12, 1)), PARIS).rain
        assertEquals(1.4, rain[0]!!, 1e-9)
        assertEquals(0.2, rain[14]!!, 1e-9)
        assertNull(rain[1])
    }

    @Test
    fun `les tranches couvrent la période, y compris au changement d'heure`() {
        for (day in listOf(LocalDate.of(2026, 10, 25), LocalDate.of(2027, 3, 28))) {
            val period = Period(PeriodType.DAY, day)
            assertEquals(48, period.fineSlots.size)
            val last = BackupFormat.measures(listOf(file("${day}T23:30" to inside(20.0))), emptyList())
            assertEquals(20.0, report(last, period, PARIS).indoor.last()!!, 1e-9)
        }
        assertEquals(365, Period.containing(PeriodType.YEAR, LocalDate.of(2026, 12, 27)).fineSlots.size)
        assertEquals(LocalDate.of(2026, 12, 21), Period.containing(PeriodType.WEEK, LocalDate.of(2026, 12, 27)).start)
        assertEquals(LocalDate.of(2027, 2, 1), Period.containing(PeriodType.MONTH, LocalDate.of(2027, 1, 31)).shift(1).start)
    }

    @Test
    fun `une semaine en cours se compare au même début de semaine, une semaine finie à la précédente entière`() {
        val measures = BackupFormat.measures(listOf(file(
            "2026-12-14T00:00" to inside(20.0), "2026-12-19T10:00" to inside(10.0), "2026-12-22T10:00" to inside(18.0))), emptyList())
        val running = Period(PeriodType.WEEK, LocalDate.of(2026, 12, 21))
        assertEquals(20.0, report(measures, running, PARIS).previous!!.indoorMean!!, 1e-9)

        val later = BackupFormat.measures(listOf(file(
            "2026-12-14T00:00" to inside(20.0), "2026-12-19T10:00" to inside(10.0), "2026-12-29T10:00" to inside(18.0))), emptyList())
        assertEquals(15.0, report(later, running, PARIS).previous!!.indoorMean!!, 1e-9)
    }

    @Test
    fun `la consigne hors gel compte comme un chauffage éteint`() {
        val measures = BackupFormat.measures(
            listOf(file("2026-08-01T10:00" to """{"t_int":28,"sp_temp":7}""", "2026-12-01T10:00" to """{"t_int":18,"sp_temp":16}""")), emptyList())
        assertEquals(listOf(null, 16.0), measures.indoor.map { it.setpoint })
    }

    @Test
    fun `un jour se compare aux autres jours de même météo`() {
        val times = (1..6).flatMap { day -> (0..47).map { "2026-12-0${day}T%02d:%02d".format(it / 2, it % 2 * 30) to day } }
        val measures = BackupFormat.measures(
            listOf(file(*times.map { (time, day) -> time to inside(19.0, on = if (day == 3) 300 else 150) }.toTypedArray())),
            listOf(file(*times.filter { it.first.endsWith("00") }.map { it.first to outside(5.0) }.toTypedArray())))
        val similar = report(measures, Period(PeriodType.DAY, LocalDate.of(2026, 12, 3)), PARIS).similarWinter!!
        assertEquals(Comparison(actual = 12.0, usual = 6.0, days = 1), similar.comparison)
        assertEquals(5, similar.others.size)
    }

    @Test
    fun `une période d'avant mesurée en partie ne sert pas de comparaison`() {
        val measures = BackupFormat.measures(listOf(file("2026-12-16T10:00" to inside(20.0), "2026-12-22T10:00" to inside(18.0))), emptyList())
        assertNull(report(measures, Period(PeriodType.WEEK, LocalDate.of(2026, 12, 21)), PARIS).previous)
    }
}
