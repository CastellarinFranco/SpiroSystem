package com.spirosystem.services;

import com.spirosystem.config.AuthProperties;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class LoginRateLimiterTest {

    private static class MutableClock extends Clock {
        private final AtomicReference<Instant> current;

        MutableClock(Instant initial) {
            this.current = new AtomicReference<>(initial);
        }

        void advanceSeconds(long seconds) {
            current.updateAndGet(t -> t.plusSeconds(seconds));
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current.get();
        }
    }

    private LoginRateLimiter limiter(MutableClock clock, int maxTrackedIps) {
        AuthProperties props = new AuthProperties();
        props.setMaxFailedAttempts(5);
        props.setLockoutWindowSeconds(900L);
        props.setMaxTrackedIps(maxTrackedIps);
        return new LoginRateLimiter(props, clock);
    }

    @Test
    void locksOutIpAfter5FailedAttemptsAndUnlocksAfterWindow() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-26T18:00:00Z"));
        LoginRateLimiter rateLimiter = limiter(clock, 100);
        String ip = "203.0.113.10";

        for (int i = 1; i <= 4; i++) {
            LoginRateLimiter.FailureResult res = rateLimiter.recordFailure(ip);
            assertThat(res.lockedOut()).isFalse();
            assertThat(res.remainingAttempts()).isEqualTo(5 - i);
        }

        LoginRateLimiter.FailureResult fifth = rateLimiter.recordFailure(ip);
        assertThat(fifth.lockedOut()).isTrue();
        assertThat(fifth.retryAfterSeconds()).isEqualTo(900L);

        assertThat(rateLimiter.remainingLockoutSeconds(ip)).isEqualTo(900L);
        assertThat(rateLimiter.remainingLockoutSeconds("203.0.113.11")).isZero();

        clock.advanceSeconds(901L);
        assertThat(rateLimiter.remainingLockoutSeconds(ip)).isZero();
    }

    @Test
    void resetsFailureCountOnSuccessfulLogin() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-26T18:00:00Z"));
        LoginRateLimiter rateLimiter = limiter(clock, 100);
        String ip = "203.0.113.20";

        rateLimiter.recordFailure(ip);
        rateLimiter.recordFailure(ip);
        rateLimiter.recordFailure(ip);
        rateLimiter.reset(ip);

        LoginRateLimiter.FailureResult next = rateLimiter.recordFailure(ip);
        assertThat(next.lockedOut()).isFalse();
        assertThat(next.remainingAttempts()).isEqualTo(4);
    }

    @Test
    void capsTrackedIpsInMemoryToPreventOom() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-26T18:00:00Z"));
        LoginRateLimiter rateLimiter = limiter(clock, 10);

        for (int i = 0; i < 25; i++) {
            rateLimiter.recordFailure("198.51.100." + i);
        }

        assertThat(rateLimiter.trackedIpCount()).isLessThanOrEqualTo(10);
    }
}
