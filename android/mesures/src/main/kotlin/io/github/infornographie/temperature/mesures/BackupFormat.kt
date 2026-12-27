package io.github.infornographie.temperature.mesures

import java.time.Instant
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Lecture des fichiers de sauvegarde écrits par le PC. Leur format est décrit dans docs/SAUVEGARDE.md. */
object BackupFormat {
    const val INDOOR_FOLDER = "mesures/netatmo"
    const val OUTDOOR_FOLDER = "mesures/meteofrance"
    const val HOME_FILE = "logement.json"
    private const val VERSION = 1

    /** Consigne hors gel : le chauffage est éteint, elle ne demande rien. */
    private const val FROST_GUARD = 7.0

    fun measures(indoorFiles: List<String>, outdoorFiles: List<String>) = Measures(
        indoorFiles.flatMap { points(it, ::indoorReading) }.sortedBy { it.at },
        outdoorFiles.flatMap { points(it, ::outdoorReading) }.sortedBy { it.at },
    )

    fun homeName(file: String): String? = root(file)["home_name"]?.jsonPrimitive?.contentOrNull

    private fun <T> points(file: String, build: (Instant, JsonObject) -> T): List<T> =
        root(file).getValue("points").jsonObject.map { (time, point) ->
            build(Instant.ofEpochSecond(time.toLong()), point.jsonObject)
        }

    private fun root(file: String): JsonObject {
        val root = Json.parseToJsonElement(file).jsonObject
        require(root["format"]?.jsonPrimitive?.intOrNull == VERSION) { "Format de sauvegarde inconnu : mets l'appli à jour." }
        return root
    }

    private fun indoorReading(at: Instant, point: JsonObject): IndoorReading {
        val on = point["boiler_on"].number()
        val off = point["boiler_off"].number()
        val total = (on ?: 0.0) + (off ?: 0.0)
        return IndoorReading(
            at,
            temperature = point["t_int"].number(),
            setpoint = point["sp_temp"].number()?.takeIf { it > FROST_GUARD },
            heatShare = if (total > 0) (on ?: 0.0) / total else null,
        )
    }

    private fun outdoorReading(at: Instant, point: JsonObject) =
        OutdoorReading(at, temperature = point["t_ext"].number(), rain = point["rr1"].number())

    private fun JsonElement?.number(): Double? = (this as? JsonPrimitive)?.doubleOrNull
}
