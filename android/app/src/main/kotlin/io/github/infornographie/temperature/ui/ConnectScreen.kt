package io.github.infornographie.temperature.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun ConnectScreen(dropboxAvailable: Boolean, onConnect: () -> Unit, onSample: () -> Unit) {
    Scaffold { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically),
        ) {
            Text("Température", style = MaterialTheme.typography.headlineMedium)
            Text("L'appli affiche les mesures que ton PC enregistre dans Dropbox. Elle les lit, sans jamais les modifier.")
            Button(onConnect, Modifier.fillMaxWidth(), enabled = dropboxAvailable) { Text("Connecter Dropbox") }
            if (!dropboxAvailable) Note("Cette version a été compilée sans clé Dropbox : seul l'exemple est disponible.")
            OutlinedButton(onSample, Modifier.fillMaxWidth()) { Text("Voir un exemple") }
        }
    }
}
