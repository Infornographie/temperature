package io.github.infornographie.temperature.ui

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.pow

/** Axe vertical aux graduations rondes. */
class ValueAxis(val min: Double, val max: Double, val step: Double) {
    val marks: List<Double> get() = List(((max - min) / step + 1.5).toInt()) { min + it * step }
    fun label(mark: Double) = number(mark, if (step < 1) 1 else 0)
    fun share(value: Double) = ((value - min) / (max - min)).toFloat()

    companion object {
        fun around(values: List<Double>, fromZero: Boolean, smallest: Double = 0.0, steps: Int = 4): ValueAxis {
            val low = if (fromZero) 0.0 else values.minOrNull() ?: 0.0
            val high = max(values.maxOrNull() ?: 0.0, low + smallest)
            val step = roundStep(max(high - low, 1e-6) / steps)
            val min = floor(low / step) * step
            return ValueAxis(min, max(ceil(high / step) * step, min + step), step)
        }

        private fun roundStep(raw: Double): Double {
            val power = 10.0.pow(floor(log10(raw)))
            return listOf(1.0, 2.0, 5.0, 10.0).first { it * power >= raw * 0.999 } * power
        }
    }
}
