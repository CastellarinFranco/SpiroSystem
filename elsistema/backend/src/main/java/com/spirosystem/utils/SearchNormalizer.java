package com.spirosystem.utils;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Utilidad para normalizar textos de búsqueda removiendo tildes/diacríticos y pasando a minúsculas.
 */
public final class SearchNormalizer {

    private static final Pattern COMBINING_MARKS = Pattern.compile("\\p{M}+");

    private SearchNormalizer() {
    }

    /**
     * Normaliza un texto de búsqueda para comparaciones insensibles a mayúsculas y tildes.
     *
     * @param value texto de entrada
     * @return texto normalizado en minúsculas sin diacríticos, o {@code ""} si es nulo o vacío
     */
    public static String normalizeForSearch(String value) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return "";
        }
        String decomposed = Normalizer.normalize(trimmed, Normalizer.Form.NFD);
        return COMBINING_MARKS.matcher(decomposed).replaceAll("").toLowerCase(Locale.ROOT);
    }

    /**
     * Normaliza un texto de búsqueda para comparaciones insensibles a mayúsculas y tildes,
     * escapando comodines SQL LIKE ({@code !}, {@code %}, {@code _}) para usar con {@code ESCAPE '!'}.
     */
    public static String normalizeForLike(String value) {
        String normalized = normalizeForSearch(value);
        if (normalized.isEmpty()) {
            return "";
        }
        return normalized
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
    }

    /**
     * Normaliza un texto de búsqueda devolviendo {@code null} cuando está vacío o en blanco.
     *
     * @param value texto de entrada
     * @return texto normalizado o {@code null}
     */
    public static String normalizeForSearchOrNull(String value) {
        String normalized = normalizeForSearch(value);
        return normalized.isEmpty() ? null : normalized;
    }
}
