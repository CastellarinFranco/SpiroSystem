package com.spirosystem.config;

import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.Setter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.Set;

/**
 * Propiedades de configuración para autenticación por clave compartida y protección contra fuerza bruta.
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "app.auth")
public class AuthProperties {

    private static final Set<String> LOOPBACK_ADDRESSES = Set.of(
            "127.0.0.1",
            "localhost",
            "::1",
            "[::1]",
            "0:0:0:0:0:0:0:1"
    );

    private static final int MIN_TOKEN_SECRET_LENGTH = 32;

    private boolean enabled = false;
    private String passwordHash = "";
    private String password = "";
    private String tokenSecret = "";
    private boolean cookieSecure = false;
    private String cookieName = "spiro_session";
    private long sessionTtlSeconds = 86400L;
    private boolean trustProxyHeaders = false;
    private int maxFailedAttempts = 5;
    private long lockoutWindowSeconds = 900L;
    private int maxTrackedIps = 10000;

    @Value("${server.address:127.0.0.1}")
    private String serverAddress = "127.0.0.1";

    @PostConstruct
    void validateOnStartup() {
        validateConfiguration(serverAddress);
    }

    /**
     * Valida en modo fail-closed que no se exponga el servidor sin credenciales y secreto válidos.
     */
    public void validateConfiguration(String bindAddress) {
        boolean isLoopback = bindAddress == null || bindAddress.isBlank()
                || LOOPBACK_ADDRESSES.contains(bindAddress.trim().toLowerCase());

        if (!isLoopback && !enabled) {
            throw new IllegalStateException(
                    "APP_AUTH_ENABLED debe ser true cuando server.address no es loopback (" + bindAddress + ")."
            );
        }

        if (!enabled) {
            return;
        }

        boolean hasHash = passwordHash != null && !passwordHash.isBlank();
        boolean hasPassword = password != null && !password.isBlank();
        if (!hasHash && !hasPassword) {
            throw new IllegalStateException(
                    "Debe configurar APP_AUTH_PASSWORD_HASH o APP_AUTH_PASSWORD cuando la autenticación está habilitada."
            );
        }

        if (hasHash) {
            String trimmedHash = passwordHash.trim();
            if (!(trimmedHash.startsWith("$2a$") || trimmedHash.startsWith("$2b$") || trimmedHash.startsWith("$2y$"))
                    || trimmedHash.length() < 59) {
                throw new IllegalStateException(
                        "APP_AUTH_PASSWORD_HASH no tiene un formato BCrypt válido."
                );
            }
        }

        if (tokenSecret == null || tokenSecret.trim().length() < MIN_TOKEN_SECRET_LENGTH) {
            throw new IllegalStateException(
                    "AUTH_TOKEN_SECRET debe tener al menos " + MIN_TOKEN_SECRET_LENGTH + " caracteres."
            );
        }
    }
}
