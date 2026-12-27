package io.github.infornographie.temperature

import android.graphics.Bitmap
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import io.github.infornographie.temperature.ui.ConnectScreen
import io.github.infornographie.temperature.ui.MeasuresScreen
import io.github.infornographie.temperature.ui.TemperatureTheme
import java.io.File
import java.time.Instant
import java.time.ZoneId
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Vérifie les écrans avec le logement d'exemple, et en garde des images dans build/captures. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "fr-rFR-w400dp-h2300dp-xhdpi", application = android.app.Application::class)
class ScreensTest {
    @get:Rule
    val compose = createComposeRule()

    private var state by mutableStateOf(
        ScreenState().show("Logement d'exemple", sampleMeasures(Instant.parse("2026-12-27T09:30:00Z")), ZoneId.of("Europe/Paris")))

    private fun showMeasures() = compose.setContent {
        TemperatureTheme { MeasuresScreen(state, {}, { state = state.select(it) }, { state = state.move(it) }, {}) }
    }

    private fun capture(name: String) {
        val file = File("build/captures/$name.png").apply { parentFile?.mkdirs() }
        file.outputStream().use { compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test
    fun `le jour s'affiche et on ne va pas au-delà des dernières mesures`() {
        showMeasures()
        compose.onNodeWithText("Dimanche 27 décembre").assertIsDisplayed()
        compose.onNodeWithContentDescription("Période suivante").assertIsNotEnabled()
        capture("jour")
        compose.onNodeWithContentDescription("Période précédente").performClick()
        compose.onNodeWithText("Samedi 26 décembre").assertIsDisplayed()
    }

    @Test
    fun `chaque vue s'affiche`() {
        showMeasures()
        for ((view, period) in listOf("Semaine" to "Lun. 21 déc. au dim. 27 déc.", "Mois" to "Décembre 2026", "Année" to "2026")) {
            compose.onNodeWithText(view).performClick()
            compose.onNodeWithText(period).assertIsDisplayed()
            capture(view.lowercase())
        }
    }

    @Test
    @Config(qualifiers = "+night")
    fun `toucher un graphique donne sa valeur`() {
        showMeasures()
        compose.onNodeWithText("Semaine").performClick()
        compose.onNodeWithContentDescription("Total de chauffage", substring = true).performScrollTo().performTouchInput { down(center); up() }
        compose.onNodeWithText("décembre : ", substring = true).assertIsDisplayed()
        compose.onNodeWithContentDescription("Courbe", substring = true).performTouchInput { down(centerRight / 2f); up() }
        capture("semaine-sombre")
    }

    @Test
    @Config(qualifiers = "h800dp")
    fun `sans clé Dropbox, seul l'exemple est proposé`() {
        compose.setContent { TemperatureTheme { ConnectScreen(dropboxAvailable = false, onConnect = {}, onSample = {}) } }
        compose.onNodeWithText("Connecter Dropbox").assertIsNotEnabled()
        capture("connexion")
    }
}
