package io.github.infornographie.temperature.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import io.github.infornographie.temperature.R
import io.github.infornographie.temperature.mesures.Period
import io.github.infornographie.temperature.mesures.PeriodType

@Composable
fun PeriodBar(period: Period, hasPrevious: Boolean, hasNext: Boolean, onType: (PeriodType) -> Unit, onMove: (Long) -> Unit) {
    Column {
        SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
            PeriodType.entries.forEachIndexed { index, type ->
                SegmentedButton(
                    selected = type == period.type,
                    onClick = { onType(type) },
                    shape = SegmentedButtonDefaults.itemShape(index, PeriodType.entries.size),
                    icon = {},
                ) { Text(typeName(type), maxLines = 1) }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = { onMove(-1) }, enabled = hasPrevious) { Icon(painterResource(R.drawable.ic_previous), "Période précédente") }
            Text(periodName(period), Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium)
            IconButton(onClick = { onMove(1) }, enabled = hasNext) { Icon(painterResource(R.drawable.ic_next), "Période suivante") }
        }
    }
}
