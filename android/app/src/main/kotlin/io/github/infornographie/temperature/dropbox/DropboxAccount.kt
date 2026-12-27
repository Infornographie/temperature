package io.github.infornographie.temperature.dropbox

import android.content.Context
import androidx.core.content.edit
import com.dropbox.core.DbxRequestConfig
import com.dropbox.core.android.Auth
import com.dropbox.core.oauth.DbxCredential
import com.dropbox.core.v2.DbxClientV2
import io.github.infornographie.temperature.BuildConfig

/** Autorisation d'accès à Dropbox, en lecture seule. */
class DropboxAccount(context: Context) {
    private val store = context.getSharedPreferences("dropbox", Context.MODE_PRIVATE)
    private val config = DbxRequestConfig.newBuilder("temperature-android").build()

    /** Faux quand l'appli a été compilée sans clé Dropbox. */
    val available = BuildConfig.DROPBOX_APP_KEY.isNotEmpty()

    val linked: Boolean get() = store.contains(CREDENTIAL)

    fun startLinking(activity: Context) = Auth.startOAuth2PKCE(activity, BuildConfig.DROPBOX_APP_KEY, config, SCOPES)

    /** À appeler au retour dans l'appli. Vrai si l'autorisation vient d'être accordée. */
    fun finishLinking(): Boolean {
        if (linked) return false
        val credential = Auth.getDbxCredential() ?: return false
        store.edit { putString(CREDENTIAL, DbxCredential.Writer.writeToString(credential)) }
        return true
    }

    /** Le client renouvelle lui-même son jeton d'accès. */
    fun client(): DbxClientV2 {
        val credential = checkNotNull(store.getString(CREDENTIAL, null)) { "Dropbox n'est pas connecté." }
        return DbxClientV2(config, DbxCredential.Reader.readFully(credential))
    }

    fun unlink() = store.edit { clear() }

    private companion object {
        const val CREDENTIAL = "credential"
        val SCOPES = listOf("files.metadata.read", "files.content.read")
    }
}
