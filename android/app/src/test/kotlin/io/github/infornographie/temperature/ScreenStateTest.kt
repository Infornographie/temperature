package io.github.infornographie.temperature

import io.github.infornographie.temperature.mesures.PeriodType
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private val PARIS = ZoneId.of("Europe/Paris")

class ScreenStateTest {
    private val sample = sampleMeasures(Instant.parse("2026-12-27T09:30:00Z"))
    private val today = ScreenState().show("Logement", sample, PARIS)

    @Test
    fun `l'écran s'ouvre sur le jour des dernières mesures`() {
        assertEquals(LocalDate.of(2026, 12, 27), today.report!!.period.start)
        assertFalse(today.hasNext)
        assertTrue(today.hasPrevious)
    }

    @Test
    fun `changer de vue garde la date affichée`() {
        assertEquals(LocalDate.of(2026, 12, 21), today.select(PeriodType.WEEK).report!!.period.start)
        val november = today.select(PeriodType.MONTH).move(-1)
        assertEquals(LocalDate.of(2026, 11, 30), november.select(PeriodType.DAY).report!!.period.start)
    }

    @Test
    fun `une mise à jour suit les dernières mesures, sauf si on regarde le passé`() {
        val tomorrow = sampleMeasures(Instant.parse("2026-12-28T09:30:00Z"))
        assertEquals(LocalDate.of(2026, 12, 28), today.show("Logement", tomorrow, PARIS).report!!.period.start)
        assertEquals(LocalDate.of(2026, 12, 26), today.move(-1).show("Logement", tomorrow, PARIS).report!!.period.start)
    }

    @Test
    fun `une sauvegarde vide n'affiche pas de période`() {
        val empty = ScreenState().show(null, sample.between(Instant.EPOCH, Instant.EPOCH), PARIS)
        assertNull(empty.report)
        assertFalse(empty.hasNext)
    }
}
