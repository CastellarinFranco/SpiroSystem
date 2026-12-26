package com.spirosystem.services;

import com.spirosystem.config.AuthProperties;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

class AuthTokenServiceTest {

    private static final String SECRET_A = "super-secreto-spiro-2026-de-al-menos-32-chars";
    private static final String SECRET_B = "otro-secreto-distinto-2026-de-32-caracteres";

    private AuthTokenService serviceWith(String secret, Instant now) {
        AuthProperties props = new AuthProperties();
        props.setEnabled(true);
        props.setTokenSecret(secret);
        props.setSessionTtlSeconds(86400L);
        return new AuthTokenService(props, Clock.fixed(now, ZoneOffset.UTC));
    }

    @Test
    void issuesAndVerifiesStatelessTokenAcrossServiceRestart() {
        Instant issuedAt = Instant.parse("2026-12-26T18:00:00Z");
        AuthTokenService issuer = serviceWith(SECRET_A, issuedAt);

        String token = issuer.issueToken();
        assertThat(token).contains(".");

        // Simula reinicio / despertar del servidor 1 hora después con el mismo secreto
        AuthTokenService restarted = serviceWith(SECRET_A, issuedAt.plusSeconds(3600));
        Optional<Instant> verifiedExp = restarted.verifyAndGetExpiry(token);

        assertThat(verifiedExp).isPresent();
        assertThat(verifiedExp.get()).isEqualTo(issuedAt.plusSeconds(86400));
    }

    @Test
    void rejectsExpiredTokenAfter24Hours() {
        Instant issuedAt = Instant.parse("2026-12-26T18:00:00Z");
        AuthTokenService issuer = serviceWith(SECRET_A, issuedAt);
        String token = issuer.issueToken();

        AuthTokenService after24h = serviceWith(SECRET_A, issuedAt.plusSeconds(86401));
        assertThat(after24h.verifyAndGetExpiry(token)).isEmpty();
    }

    @Test
    void rejectsTamperedTokenOrDifferentSecret() {
        Instant issuedAt = Instant.parse("2026-12-26T18:00:00Z");
        AuthTokenService issuer = serviceWith(SECRET_A, issuedAt);
        String token = issuer.issueToken();

        String tampered = token.substring(0, token.length() - 2) + "aa";
        assertThat(issuer.verifyAndGetExpiry(tampered)).isEmpty();

        AuthTokenService wrongSecret = serviceWith(SECRET_B, issuedAt.plusSeconds(60));
        assertThat(wrongSecret.verifyAndGetExpiry(token)).isEmpty();
    }

    @Test
    void rejectsNullOrMalformedToken() {
        AuthTokenService service = serviceWith(SECRET_A, Instant.parse("2026-12-26T18:00:00Z"));

        assertThat(service.verifyAndGetExpiry(null)).isEmpty();
        assertThat(service.verifyAndGetExpiry("")).isEmpty();
        assertThat(service.verifyAndGetExpiry("sin-punto")).isEmpty();
        assertThat(service.verifyAndGetExpiry("a.b.c")).isEmpty();
    }
}
