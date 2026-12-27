package io.github.infornographie.temperature.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import io.github.infornographie.temperature.R
import io.github.infornographie.temperature.ScreenState
import io.github.infornographie.temperature.mesures.Measures
import io.github.infornographie.temperature.mesures.Period
import io.github.infornographie.temperature.mesures.PeriodType
import java.time.LocalDateTime
import java.time.ZoneId

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MeasuresScreen(state: ScreenState, onRefresh: () -> Unit, onType: (PeriodType) -> Unit, onMove: (Long) -> Unit, onLeave: () -> Unit) {
    Scaffold(topBar = {
        TopAppBar(
            title = { Text(state.homeName ?: "Température", maxLines = 1) },
            actions = {
                if (state.linked) IconButton(onRefresh, enabled = !state.refreshing) { Icon(painterResource(R.drawable.ic_refresh), "Mettre à jour") }
            },
        )
    }) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (state.refreshing) LinearProgressIndicator(Modifier.fillMaxWidth())
            state.message?.let { Note(it) }
            val measures = state.measures
            val report = state.report
            if (measures != null && report != null) {
                LatestReadings(measures, state.zone)
                PeriodBar(report.period, state.hasPrevious, state.hasNext, onType, onMove)
                partialNote(measures, report.period, state.zone)?.let { Note(it) }
                PeriodFigures(report)
                MainChart(report)
                TotalCharts(report)
                report.similarWinter?.let { SimilarWinterChart(it) }
                report.similarSummer?.let { SimilarSummerChart(it) }
            } else if (measures != null && !state.refreshing) {
                Text("Aucune mesure dans le dossier Dropbox de l'appli.")
                Note("Sur le PC, indique ce dossier comme dossier de sauvegarde dans la configuration, puis reviens ici.")
            }
            TextButton(onLeave, enabled = !state.refreshing) { Text(if (state.linked) "Déconnecter Dropbox" else "Quitter l'exemple") }
        }
    }
}

private fun partialNote(measures: Measures, period: Period, zone: ZoneId): String? {
    val first = LocalDateTime.ofInstant(measures.first ?: return null, zone)
    return if (first.toLocalDate() > period.start) "Mesures disponibles depuis le ${fullDay(first)}." else null
}
