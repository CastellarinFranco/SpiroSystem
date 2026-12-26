package com.spirosystem.config;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AuthPropertiesTest {

    private static final String VALID_SECRET = "0123456789abcdef0123456789abcdef";

    @Test
    void allowsLoopbackStartupWhenAuthDisabledWithoutSecrets() {
        AuthProperties props = new AuthProperties();
        props.setEnabled(false);

        assertThatNoException().isThrownBy(() -> props.validateConfiguration("127.0.0.1"));
        assertThatNoException().isThrownBy(() -> props.validateConfiguration("localhost"));
        assertThatNoException().isThrownBy(() -> props.validateConfiguration("::1"));
    }

    @Test
    void rejectsNonLoopbackStartupWithoutAuthOrSecrets() {
        AuthProperties props = new AuthProperties();
        props.setEnabled(false);

        assertThatThrownBy(() -> props.validateConfiguration("0.0.0.0"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_AUTH_ENABLED");
    }

    @Test
    void rejectsEnabledAuthWithoutPasswordOrHash() {
        AuthProperties props = new AuthProperties();
        props.setEnabled(true);
        props.setTokenSecret(VALID_SECRET);

        assertThatThrownBy(() -> props.validateConfiguration("127.0.0.1"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_AUTH_PASSWORD");
    }

    @Test
    void rejectsEnabledAuthWithShortTokenSecret() {
        AuthProperties props = new AuthProperties();
        props.setEnabled(true);
        props.setPassword("mi-clave-segura");
        props.setTokenSecret("demasiado-corta");

        assertThatThrownBy(() -> props.validateConfiguration("127.0.0.1"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("AUTH_TOKEN_SECRET");
    }

    @Test
    void acceptsValidBcryptHashAndSecretOnPublicBind() {
        AuthProperties props = new AuthProperties();
        props.setEnabled(true);
        props.setPasswordHash(new BCryptPasswordEncoder().encode("clave-super-segura-2026"));
        props.setTokenSecret(VALID_SECRET);

        assertThatNoException().isThrownBy(() -> props.validateConfiguration("0.0.0.0"));
    }

    @Test
    void rejectsInvalidBcryptHashFormat() {
        AuthProperties props = new AuthProperties();
        props.setEnabled(true);
        props.setPasswordHash("not-a-bcrypt-hash");
        props.setTokenSecret(VALID_SECRET);

        assertThatThrownBy(() -> props.validateConfiguration("0.0.0.0"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_AUTH_PASSWORD_HASH");
    }
}
