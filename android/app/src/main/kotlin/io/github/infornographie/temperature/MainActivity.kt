package io.github.infornographie.temperature

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.infornographie.temperature.ui.ConnectScreen
import io.github.infornographie.temperature.ui.MeasuresScreen
import io.github.infornographie.temperature.ui.TemperatureTheme

class MainActivity : ComponentActivity() {
    private val model: MeasuresViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val state by model.state.collectAsStateWithLifecycle()
            TemperatureTheme {
                if (state.linked || state.measures != null) {
                    MeasuresScreen(state, model::refresh, model::selectType, model::move, model::leave)
                } else {
                    ConnectScreen(state.dropboxAvailable, onConnect = { model.link(this) }, onSample = model::showSample)
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        model.resume()
    }
}
