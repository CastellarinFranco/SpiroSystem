package com.spirosystem.services;

import com.spirosystem.config.AuthProperties;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class AuthServiceTest {

    private static final String VALID_SECRET = "super-secreto-spiro-2026-de-al-menos-32-chars";

    private AuthService buildService(String rawPassword, boolean useBcrypt) {
        AuthProperties props = new AuthProperties();
        props.setEnabled(true);
        props.setTokenSecret(VALID_SECRET);
        props.setSessionTtlSeconds(86400L);
        props.setMaxFailedAttempts(5);
        props.setLockoutWindowSeconds(900L);
        props.setMaxTrackedIps(100);
        if (useBcrypt) {
            props.setPasswordHash(new BCryptPasswordEncoder().encode(rawPassword));
        } else {
            props.setPassword(rawPassword);
        }
        Clock clock = Clock.fixed(Instant.parse("2026-12-26T18:00:00Z"), ZoneOffset.UTC);
        return new AuthService(props, new AuthTokenService(props, clock), new LoginRateLimiter(props, clock));
    }

    @Test
    void authenticatesValidPasswordWithBcryptAndIssuesToken() {
        AuthService service = buildService("SpiroTaller2026!", true);

        AuthService.LoginOutcome outcome = service.login("SpiroTaller2026!", "198.51.100.5");

        assertThat(outcome.status()).isEqualTo(AuthService.LoginStatus.SUCCESS);
        assertThat(outcome.token()).isNotBlank();
        assertThat(outcome.expiresAt()).isEqualTo(Instant.parse("2026-12-27T18:00:00Z"));
    }

    @Test
    void authenticatesValidPasswordInConstantTimeMode() {
        AuthService service = buildService("ClavePlana2026!", false);

        AuthService.LoginOutcome ok = service.login("ClavePlana2026!", "198.51.100.6");
        AuthService.LoginOutcome bad = service.login("ClaveIncorrecta", "198.51.100.6");

        assertThat(ok.status()).isEqualTo(AuthService.LoginStatus.SUCCESS);
        assertThat(bad.status()).isEqualTo(AuthService.LoginStatus.INVALID_CREDENTIALS);
    }

    @Test
    void locksOutIpAfterRepeatedFailuresWithoutLeakingSecrets() {
        AuthService service = buildService("SpiroTaller2026!", true);
        String ip = "198.51.100.9";

        for (int i = 0; i < 4; i++) {
            AuthService.LoginOutcome fail = service.login("wrong", ip);
            assertThat(fail.status()).isEqualTo(AuthService.LoginStatus.INVALID_CREDENTIALS);
            assertThat(fail.remainingAttempts()).isEqualTo(4 - i);
        }

        AuthService.LoginOutcome fifth = service.login("wrong", ip);
        assertThat(fifth.status()).isEqualTo(AuthService.LoginStatus.LOCKED_OUT);
        assertThat(fifth.retryAfterSeconds()).isEqualTo(900L);

        // Incluso enviando la clave correcta mientras está bloqueado sigue bloqueado
        AuthService.LoginOutcome lockedEvenValid = service.login("SpiroTaller2026!", ip);
        assertThat(lockedEvenValid.status()).isEqualTo(AuthService.LoginStatus.LOCKED_OUT);
        assertThat(lockedEvenValid.token()).isNull();
    }
}
