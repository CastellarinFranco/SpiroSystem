package com.spirosystem.services;

import com.spirosystem.config.AuthProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Optional;

/**
 * Coordina verificación de clave compartida, bloqueo por fuerza bruta y emisión/validación de sesión.
 */
@Service
@RequiredArgsConstructor
public class AuthService {

    public enum LoginStatus {
        SUCCESS,
        INVALID_CREDENTIALS,
        LOCKED_OUT
    }

    public record LoginOutcome(
            LoginStatus status,
            String token,
            Instant expiresAt,
            int remainingAttempts,
            long retryAfterSeconds
    ) {}

    private final AuthProperties authProperties;
    private final AuthTokenService tokenService;
    private final LoginRateLimiter rateLimiter;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public boolean isAuthEnabled() {
        return authProperties.isEnabled();
    }

    public LoginOutcome login(String rawPassword, String clientIp) {
        long lockoutRemaining = rateLimiter.remainingLockoutSeconds(clientIp);
        if (lockoutRemaining > 0) {
            return new LoginOutcome(LoginStatus.LOCKED_OUT, null, null, 0, lockoutRemaining);
        }

        if (rawPassword == null || rawPassword.isBlank() || !matchesConfiguredSecret(rawPassword)) {
            LoginRateLimiter.FailureResult failure = rateLimiter.recordFailure(clientIp);
            if (failure.lockedOut()) {
                return new LoginOutcome(LoginStatus.LOCKED_OUT, null, null, 0, failure.retryAfterSeconds());
            }
            return new LoginOutcome(LoginStatus.INVALID_CREDENTIALS, null, null, failure.remainingAttempts(), 0L);
        }

        rateLimiter.reset(clientIp);
        String token = tokenService.issueToken();
        Instant expiresAt = tokenService.computeExpiry();
        return new LoginOutcome(LoginStatus.SUCCESS, token, expiresAt, authProperties.getMaxFailedAttempts(), 0L);
    }

    public Optional<Instant> verifySessionToken(String token) {
        return tokenService.verifyAndGetExpiry(token);
    }

    private boolean matchesConfiguredSecret(String rawPassword) {
        String hash = authProperties.getPasswordHash();
        if (hash != null && !hash.isBlank()) {
            return passwordEncoder.matches(rawPassword, hash.trim());
        }
        String configuredPassword = authProperties.getPassword();
        if (configuredPassword == null || configuredPassword.isBlank()) {
            return false;
        }
        return constantTimeEqualsSha256(rawPassword, configuredPassword);
    }

    private static boolean constantTimeEqualsSha256(String a, String b) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashA = digest.digest(a.getBytes(StandardCharsets.UTF_8));
            byte[] hashB = digest.digest(b.getBytes(StandardCharsets.UTF_8));
            return MessageDigest.isEqual(hashA, hashB);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 no disponible", ex);
        }
    }
}
