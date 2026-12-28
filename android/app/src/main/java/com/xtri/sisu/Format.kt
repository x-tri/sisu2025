package com.xtri.sisu

import java.text.NumberFormat
import java.util.Locale

/** Brazilian number formats, matching the iOS app's. */
object Format {
    private val ptBR: Locale = Locale.forLanguageTag("pt-BR")

    private fun number(min: Int, max: Int) = NumberFormat.getNumberInstance(ptBR).apply {
        minimumFractionDigits = min
        maximumFractionDigits = max
    }

    /** Truncate only for display. Do not round a hundredth into the next tenth. */
    fun score(value: Double): String = value.toBigDecimal().setScale(1, java.math.RoundingMode.DOWN)
        .toPlainString().replace('.', ',')
    fun gap(value: Double) = if (value > 0 && value < .1) "menos de 0,1" else score(value)

    /** 288958 → "288.958". */
    fun grouped(value: Int): String = number(0, 0).format(value)

    /** 2488887 → "2,49 mi"; 288958 → "289 mil". */
    fun compact(value: Int): String {
        val (divisor, unit) = when {
            value >= 1_000_000_000 -> 1e9 to "bi"
            value >= 1_000_000 -> 1e6 to "mi"
            value >= 1_000 -> 1e3 to "mil"
            else -> return grouped(value)
        }
        val scaled = value / divisor
        // Like Swift's compactName: up to two decimals, but three significant digits at most.
        val digits = when {
            scaled >= 100 -> 0
            scaled >= 10 -> 1
            else -> 2
        }
        return "${number(0, digits).format(scaled)} $unit"
    }

    /** 0.64 → "64%"; small shares keep a decimal when they have one, so 0.018 → "1,8%" and 0.09 → "9%". */
    fun percent(value: Double): String = number(0, if (value < 0.1) 1 else 0).format(value * 100) + "%"

    /** A weight or a minimum, as the iOS `formatted()`: 3 → "3", 2.5 → "2,5". */
    fun plain(value: Double): String = number(0, 2).format(value)
}
