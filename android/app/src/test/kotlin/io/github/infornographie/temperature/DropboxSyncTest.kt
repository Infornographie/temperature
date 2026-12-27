package io.github.infornographie.temperature

import com.dropbox.core.DbxRequestConfig
import com.dropbox.core.http.HttpRequestor
import com.dropbox.core.v2.DbxClientV2
import io.github.infornographie.temperature.dropbox.downloadChanges
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

private const val DECEMBER = "mesures/netatmo/2026-12.json"

@RunWith(RobolectricTestRunner::class)
class DropboxSyncTest {
    private val copy = LocalCopy(RuntimeEnvironment.getApplication())
    private val dropbox = FakeDropbox()
    private val client = DbxClientV2(DbxRequestConfig.newBuilder("test").withHttpRequestor(dropbox).build(), "jeton")

    @Before
    fun clear() = copy.clear()

    @Test
    fun `seules les mesures nouvelles ou modifiées sont téléchargées`() {
        dropbox.files["/$DECEMBER"] = "111111111" to "un"
        dropbox.files["/logement.json"] = "111111111" to "maison"
        dropbox.files["/archives/2026-12.zip"] = "111111111" to "archive"
        dropbox.files["/mesures/netatmo/2026-12 (conflit).json"] = "111111111" to "conflit"
        downloadChanges(client, copy)
        assertEquals(setOf("/$DECEMBER", "/logement.json"), dropbox.downloads.toSet())
        assertEquals(listOf("un"), copy.readAll("mesures/netatmo"))

        dropbox.downloads.clear()
        downloadChanges(client, copy)
        assertEquals(emptyList<String>(), dropbox.downloads)

        dropbox.files["/$DECEMBER"] = "222222222" to "deux"
        downloadChanges(client, copy)
        assertEquals(listOf("/$DECEMBER"), dropbox.downloads)
        assertEquals("deux", copy.read(DECEMBER))
    }

    @Test
    fun `oublier la copie efface tout`() {
        dropbox.files["/$DECEMBER"] = "111111111" to "un"
        downloadChanges(client, copy)
        copy.clear()
        assertNull(copy.read(DECEMBER))
        assertNull(copy.revision(DECEMBER))
    }
}

/** Répond comme l'API Dropbox : liste du dossier et téléchargement. Chaque fichier vaut (révision, contenu). */
private class FakeDropbox : HttpRequestor() {
    val files = mutableMapOf<String, Pair<String, String>>()
    val downloads = mutableListOf<String>()

    override fun doGet(url: String, headers: Iterable<Header>) = error("Appel inattendu : $url")
    override fun startPut(url: String, headers: Iterable<Header>) = error("Appel inattendu : $url")

    override fun startPost(url: String, headers: Iterable<Header>) = object : Uploader() {
        private val body = ByteArrayOutputStream()
        override fun getBody() = body
        override fun close() = Unit
        override fun abort() = Unit
        override fun finish(): Response = when {
            url.endsWith("/files/list_folder") ->
                Response(200, stream("""{"entries":[${files.keys.joinToString { metadata(it, tagged = true) }}],"cursor":"c","has_more":false}"""), emptyMap())
            url.endsWith("/files/download") -> {
                val path = Regex("\"path\":\"([^\"]+)\"").find(headers.first { it.key == "Dropbox-API-Arg" }.value)!!.groupValues[1]
                downloads += path
                Response(200, stream(files.getValue(path).second), mapOf("dropbox-api-result" to listOf(metadata(path, tagged = false))))
            }
            else -> error("Appel inattendu : $url")
        }
    }

    private fun stream(text: String) = ByteArrayInputStream(text.toByteArray())

    private fun metadata(path: String, tagged: Boolean): String {
        val (revision, content) = files.getValue(path)
        val tag = if (tagged) """".tag":"file",""" else ""
        return """{$tag"name":"${path.substringAfterLast('/')}","id":"id:${path.hashCode()}","client_modified":"2026-12-27T10:00:00Z",""" +
            """"server_modified":"2026-12-27T10:00:00Z","rev":"$revision","size":${content.length},"path_lower":"$path"}"""
    }
}
