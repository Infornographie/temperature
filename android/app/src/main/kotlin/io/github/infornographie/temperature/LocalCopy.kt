package io.github.infornographie.temperature

import android.content.Context
import android.util.AtomicFile
import androidx.core.content.edit
import java.io.File

/** Copie de la sauvegarde gardée sur le téléphone, pour l'afficher sans réseau. */
class LocalCopy(context: Context) {
    private val folder = File(context.filesDir, "sauvegarde")
    private val revisions = context.getSharedPreferences("revisions", Context.MODE_PRIVATE)

    fun revision(path: String): String? = revisions.getString(path, null)

    fun write(path: String, content: ByteArray, revision: String) {
        val file = File(folder, path)
        file.parentFile?.mkdirs()
        val target = AtomicFile(file)
        val stream = target.startWrite()
        try {
            stream.write(content)
            target.finishWrite(stream)
        } catch (error: Throwable) {
            target.failWrite(stream)
            throw error
        }
        revisions.edit { putString(path, revision) }
    }

    fun read(path: String): String? = File(folder, path).takeIf { it.exists() }?.readText()

    fun readAll(path: String): List<String> =
        File(folder, path).listFiles { file -> file.extension == "json" }.orEmpty().map { it.readText() }

    fun clear() {
        folder.deleteRecursively()
        revisions.edit { clear() }
    }
}
