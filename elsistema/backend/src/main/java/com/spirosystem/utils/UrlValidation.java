package com.spirosystem.utils;

import java.net.URI;

/**
 * Utilidad compartida para validar URLs HTTP/HTTPS opcionales en DTOs sin duplicacion.
 */
public final class UrlValidation {

    private UrlValidation() {
    }

    public static boolean isOptionalHttpUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return true;
        }
        String trimmed = rawUrl.trim();
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme();
            return scheme != null
                    && (scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))
                    && uri.getHost() != null
                    && !uri.getHost().isBlank();
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
