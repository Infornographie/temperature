package io.github.infornographie.temperature.dropbox

import com.dropbox.core.v2.DbxClientV2
import com.dropbox.core.v2.files.FileMetadata
import io.github.infornographie.temperature.LocalCopy
import io.github.infornographie.temperature.mesures.BackupFormat
import java.io.ByteArrayOutputStream

private val USEFUL_FILE = Regex("(${BackupFormat.INDOOR_FOLDER}|${BackupFormat.OUTDOOR_FOLDER})/\\d{4}-\\d{2}\\.json|${Regex.escape(BackupFormat.HOME_FILE)}")

/** Télécharge les fichiers nouveaux ou modifiés depuis la dernière fois. */
fun downloadChanges(client: DbxClientV2, copy: LocalCopy) {
    for (file in listFiles(client)) {
        val remote = file.pathLower ?: continue   // fichier hors du dossier visible
        val path = remote.removePrefix("/")
        if (!USEFUL_FILE.matches(path) || copy.revision(path) == file.rev) continue
        val content = ByteArrayOutputStream()
        val downloaded = client.files().download(remote).download(content)
        copy.write(path, content.toByteArray(), downloaded.rev)
    }
}

private fun listFiles(client: DbxClientV2): List<FileMetadata> {
    var page = client.files().listFolderBuilder("").withRecursive(true).start()
    val entries = page.entries.toMutableList()
    while (page.hasMore) {
        page = client.files().listFolderContinue(page.cursor)
        entries += page.entries
    }
    return entries.filterIsInstance<FileMetadata>()
}
