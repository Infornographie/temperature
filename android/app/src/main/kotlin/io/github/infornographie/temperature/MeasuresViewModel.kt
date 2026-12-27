package io.github.infornographie.temperature

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.dropbox.core.InvalidAccessTokenException
import com.dropbox.core.NetworkIOException
import com.dropbox.core.oauth.DbxOAuthException
import io.github.infornographie.temperature.dropbox.DropboxAccount
import io.github.infornographie.temperature.dropbox.downloadChanges
import io.github.infornographie.temperature.mesures.BackupFormat
import io.github.infornographie.temperature.mesures.Measures
import io.github.infornographie.temperature.mesures.PeriodType
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MeasuresViewModel(application: Application) : AndroidViewModel(application) {
    private val account = DropboxAccount(application)
    private val copy = LocalCopy(application)

    private val mutableState = MutableStateFlow(ScreenState(dropboxAvailable = account.available, linked = account.linked))
    val state: StateFlow<ScreenState> = mutableState

    fun link(activity: Context) = account.startLinking(activity)

    /** Retour au premier plan : fin d'une éventuelle autorisation, puis mise à jour. */
    fun resume() {
        if (account.finishLinking()) mutableState.update { it.copy(linked = true) }
        if (state.value.linked) refresh()
    }

    fun refresh() {
        if (state.value.refreshing) return
        mutableState.update { it.copy(refreshing = true, message = null) }
        viewModelScope.launch {
            var message = attempt { if (state.value.measures == null) show(readCopy()) }
            message = attempt {
                withContext(Dispatchers.IO) { downloadChanges(account.client(), copy) }
                show(readCopy())
            } ?: message.takeIf { state.value.measures == null }
            mutableState.update { it.copy(refreshing = false, message = message) }
        }
    }

    fun showSample() {
        viewModelScope.launch { show(withContext(Dispatchers.Default) { Home("Logement d'exemple", sampleMeasures(Instant.now())) }) }
    }

    /** Quitte l'exemple, ou oublie le compte Dropbox et sa copie. La sauvegarde elle-même n'est pas touchée. */
    fun leave() {
        account.unlink()
        copy.clear()
        mutableState.value = ScreenState(dropboxAvailable = account.available)
    }

    fun selectType(type: PeriodType) = mutableState.update { it.select(type) }
    fun move(steps: Long) = mutableState.update { it.move(steps) }

    private class Home(val name: String?, val measures: Measures)

    private suspend fun readCopy() = withContext(Dispatchers.IO) {
        Home(
            copy.read(BackupFormat.HOME_FILE)?.let(BackupFormat::homeName),
            BackupFormat.measures(copy.readAll(BackupFormat.INDOOR_FOLDER), copy.readAll(BackupFormat.OUTDOOR_FOLDER)),
        )
    }

    private fun show(home: Home) = mutableState.update { it.show(home.name, home.measures, ZoneId.systemDefault()) }

    /** Renvoie null si tout s'est bien passé, sinon l'explication à afficher. */
    private suspend fun attempt(action: suspend () -> Unit): String? = try {
        action()
        null
    } catch (error: CancellationException) {
        throw error
    } catch (error: Exception) {
        when (error) {
            is NetworkIOException -> "Pas de réseau : voici la dernière copie reçue."
            is InvalidAccessTokenException, is DbxOAuthException -> "Dropbox demande une nouvelle autorisation : déconnecte puis reconnecte le compte."
            else -> "Mise à jour impossible : ${error.message}"
        }
    }
}
