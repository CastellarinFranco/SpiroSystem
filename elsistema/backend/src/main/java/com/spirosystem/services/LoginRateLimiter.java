package com.spirosystem.services;

import com.spirosystem.config.AuthProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limitador de intentos fallidos de login por IP con cota máxima de memoria para planes de 512 MB.
 */
@Service
public class LoginRateLimiter {

    public record FailureResult(boolean lockedOut, int remainingAttempts, long retryAfterSeconds) {}

    private record AttemptRecord(int failures, Instant windowStart, Instant lockedUntil) {}

    private final AuthProperties authProperties;
    private final Clock clock;
    private final ConcurrentHashMap<String, AttemptRecord> attemptsByIp = new ConcurrentHashMap<>();

    @Autowired
    public LoginRateLimiter(AuthProperties authProperties, Clock clock) {
        this.authProperties = authProperties;
        this.clock = clock;
    }

    public long remainingLockoutSeconds(String ip) {
        String key = normalizeIp(ip);
        AttemptRecord record = attemptsByIp.get(key);
        if (record == null || record.lockedUntil() == null) {
            return 0L;
        }
        Instant now = clock.instant();
        if (!now.isBefore(record.lockedUntil())) {
            attemptsByIp.remove(key, record);
            return 0L;
        }
        return Math.max(1L, record.lockedUntil().getEpochSecond() - now.getEpochSecond());
    }

    public FailureResult recordFailure(String ip) {
        String key = normalizeIp(ip);
        Instant now = clock.instant();
        long windowSeconds = Math.max(1L, authProperties.getLockoutWindowSeconds());
        int maxAttempts = Math.max(1, authProperties.getMaxFailedAttempts());

        evictIfNeeded(now);

        AttemptRecord updated = attemptsByIp.compute(key, (k, existing) -> {
            if (existing == null || isWindowExpired(existing, now, windowSeconds)) {
                int failures = 1;
                Instant lockedUntil = failures >= maxAttempts ? now.plusSeconds(windowSeconds) : null;
                return new AttemptRecord(failures, now, lockedUntil);
            }
            if (existing.lockedUntil() != null && now.isBefore(existing.lockedUntil())) {
                return existing;
            }
            int failures = existing.failures() + 1;
            Instant lockedUntil = failures >= maxAttempts ? now.plusSeconds(windowSeconds) : null;
            return new AttemptRecord(failures, existing.windowStart(), lockedUntil);
        });

        if (updated.lockedUntil() != null && now.isBefore(updated.lockedUntil())) {
            long retryAfter = Math.max(1L, updated.lockedUntil().getEpochSecond() - now.getEpochSecond());
            return new FailureResult(true, 0, retryAfter);
        }
        return new FailureResult(false, Math.max(0, maxAttempts - updated.failures()), 0L);
    }

    public void reset(String ip) {
        attemptsByIp.remove(normalizeIp(ip));
    }

    public int trackedIpCount() {
        return attemptsByIp.size();
    }

    private boolean isWindowExpired(AttemptRecord record, Instant now, long windowSeconds) {
        if (record.lockedUntil() != null) {
            return !now.isBefore(record.lockedUntil());
        }
        return !now.isBefore(record.windowStart().plusSeconds(windowSeconds));
    }

    private void evictIfNeeded(Instant now) {
        int maxEntries = Math.max(1, authProperties.getMaxTrackedIps());
        if (attemptsByIp.size() < maxEntries) {
            return;
        }
        long windowSeconds = Math.max(1L, authProperties.getLockoutWindowSeconds());
        Iterator<Map.Entry<String, AttemptRecord>> it = attemptsByIp.entrySet().iterator();
        while (it.hasNext() && attemptsByIp.size() >= maxEntries) {
            Map.Entry<String, AttemptRecord> entry = it.next();
            if (isWindowExpired(entry.getValue(), now, windowSeconds)) {
                it.remove();
            }
        }
        // Si todas están vigentes, expulsa entradas excedentes para respetar el tope de memoria
        it = attemptsByIp.entrySet().iterator();
        while (it.hasNext() && attemptsByIp.size() >= maxEntries) {
            it.next();
            it.remove();
        }
    }

    private static String normalizeIp(String ip) {
        return (ip == null || ip.isBlank()) ? "unknown" : ip.trim();
    }
}
