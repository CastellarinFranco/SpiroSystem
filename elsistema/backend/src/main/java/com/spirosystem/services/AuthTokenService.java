package com.spirosystem.services;

import com.spirosystem.config.AuthProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Emite y verifica tokens de sesión stateless firmados con HMAC-SHA256.
 */
@Service
public class AuthTokenService {

    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder URL_DECODER = Base64.getUrlDecoder();
    private static final Pattern EXP_PATTERN = Pattern.compile("\"exp\":(\\d+)");

    private final AuthProperties authProperties;
    private final Clock clock;

    @Autowired
    public AuthTokenService(AuthProperties authProperties, Clock clock) {
        this.authProperties = authProperties;
        this.clock = clock;
    }

    public Instant computeExpiry() {
        return clock.instant().plusSeconds(authProperties.getSessionTtlSeconds());
    }

    public String issueToken() {
        Instant now = clock.instant();
        Instant exp = now.plusSeconds(authProperties.getSessionTtlSeconds());
        String payloadJson = "{\"iat\":" + now.getEpochSecond() + ",\"exp\":" + exp.getEpochSecond() + "}";
        String encodedPayload = URL_ENCODER.encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
        byte[] signature = sign(encodedPayload);
        return encodedPayload + "." + URL_ENCODER.encodeToString(signature);
    }

    public Optional<Instant> verifyAndGetExpiry(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        String secret = authProperties.getTokenSecret();
        if (secret == null || secret.isBlank()) {
            return Optional.empty();
        }

        String[] parts = token.split("\\.", -1);
        if (parts.length != 2 || parts[0].isEmpty() || parts[1].isEmpty()) {
            return Optional.empty();
        }

        byte[] providedSig;
        byte[] payloadBytes;
        try {
            providedSig = URL_DECODER.decode(parts[1]);
            payloadBytes = URL_DECODER.decode(parts[0]);
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }

        byte[] expectedSig = sign(parts[0]);
        if (!MessageDigest.isEqual(expectedSig, providedSig)) {
            return Optional.empty();
        }

        String payloadJson = new String(payloadBytes, StandardCharsets.UTF_8);
        Matcher matcher = EXP_PATTERN.matcher(payloadJson);
        if (!matcher.find()) {
            return Optional.empty();
        }

        long expEpoch;
        try {
            expEpoch = Long.parseLong(matcher.group(1));
        } catch (NumberFormatException ex) {
            return Optional.empty();
        }

        Instant expInstant = Instant.ofEpochSecond(expEpoch);
        if (clock.instant().isAfter(expInstant)) {
            return Optional.empty();
        }
        return Optional.of(expInstant);
    }

    private byte[] sign(String encodedPayload) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            SecretKeySpec keySpec = new SecretKeySpec(
                    authProperties.getTokenSecret().getBytes(StandardCharsets.UTF_8),
                    HMAC_ALGORITHM
            );
            mac.init(keySpec);
            return mac.doFinal(encodedPayload.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("No se pudo firmar el token de sesión", ex);
        }
    }
}
