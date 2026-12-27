package io.github.infornographie.temperature.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/** Une couleur par mesure, la même partout. Palettes vérifiées pour le daltonisme et le contraste, en clair et en sombre. */
data class MeasureColors(val indoor: Color, val outdoor: Color, val heat: Color, val rain: Color)

private val DarkMeasures = MeasureColors(Color(0xFFCC8A2E), Color(0xFF0F9AA8), Color(0xFFD0434F), Color(0xFF4A6FC4))
private val LightMeasures = MeasureColors(Color(0xFFB86E00), Color(0xFF008A9C), Color(0xFFC23B47), Color(0xFF4A63B8))

private val DarkScheme = darkColorScheme(
    primary = Color(0xFFE0A34E), onPrimary = Color(0xFF1B140A),
    secondaryContainer = Color(0xFF3A3326), onSecondaryContainer = Color(0xFFF5C98A),
    background = Color(0xFF161A20), onBackground = Color(0xFFE9E6DD),
    surface = Color(0xFF161A20), onSurface = Color(0xFFE9E6DD), onSurfaceVariant = Color(0xFFA3ABB8),
    surfaceContainer = Color(0xFF1E232B), outline = Color(0xFF5A6472), outlineVariant = Color(0xFF2B323D),
)
private val LightScheme = lightColorScheme(
    primary = Color(0xFF8A5200), onPrimary = Color.White,
    secondaryContainer = Color(0xFFFFE3BF), onSecondaryContainer = Color(0xFF4A2C00),
    background = Color(0xFFF4F2EC), onBackground = Color(0xFF1E232B),
    surface = Color(0xFFF4F2EC), onSurface = Color(0xFF1E232B), onSurfaceVariant = Color(0xFF5A6270),
    surfaceContainer = Color.White, outline = Color(0xFF8B93A1), outlineVariant = Color(0xFFDFDCD3),
)

val LocalMeasureColors = staticCompositionLocalOf { DarkMeasures }

@Composable
fun TemperatureTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    CompositionLocalProvider(LocalMeasureColors provides if (dark) DarkMeasures else LightMeasures) {
        MaterialTheme(colorScheme = if (dark) DarkScheme else LightScheme, content = content)
    }
}
