package com.spirosystem.controllers;

import com.spirosystem.config.AuthProperties;
import com.spirosystem.dto.ApiErrorResponse;
import com.spirosystem.dto.AuthLoginRequest;
import com.spirosystem.dto.AuthStatusResponse;
import com.spirosystem.services.AuthService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthProperties authProperties;
    private final AuthService authService;

    @GetMapping("/status")
    public ResponseEntity<AuthStatusResponse> status(HttpServletRequest request) {
        if (!authProperties.isEnabled()) {
            return ResponseEntity.ok(new AuthStatusResponse(false, true, null));
        }
        String token = extractCookieValue(request, authProperties.getCookieName());
        Optional<Instant> expiresAt = authService.verifySessionToken(token);
        return ResponseEntity.ok(new AuthStatusResponse(true, expiresAt.isPresent(), expiresAt.orElse(null)));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(
            @Valid @RequestBody AuthLoginRequest request,
            HttpServletRequest httpRequest
    ) {
        if (!authProperties.isEnabled()) {
            return ResponseEntity.ok(new AuthStatusResponse(false, true, null));
        }

        String clientIp = resolveClientIp(httpRequest);
        AuthService.LoginOutcome outcome = authService.login(request.password(), clientIp);

        return switch (outcome.status()) {
            case SUCCESS -> {
                ResponseCookie cookie = buildSessionCookie(outcome.token(), authProperties.getSessionTtlSeconds());
                yield ResponseEntity.ok()
                        .header(HttpHeaders.SET_COOKIE, cookie.toString())
                        .body(new AuthStatusResponse(true, true, outcome.expiresAt()));
            }
            case LOCKED_OUT -> {
                long minutes = Math.max(1L, (outcome.retryAfterSeconds() + 59L) / 60L);
                String msg = "Demasiados intentos fallidos. Volvé a intentar en "
                        + minutes + (minutes == 1 ? " minuto." : " minutos.");
                yield ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                        .header(HttpHeaders.RETRY_AFTER, String.valueOf(outcome.retryAfterSeconds()))
                        .body(ApiErrorResponse.of(429, "TOO_MANY_ATTEMPTS", msg));
            }
            case INVALID_CREDENTIALS -> {
                int remaining = outcome.remainingAttempts();
                String msg = remaining == 1
                        ? "La clave ingresada no es correcta. Te queda 1 intento."
                        : "La clave ingresada no es correcta. Te quedan " + remaining + " intentos.";
                yield ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(ApiErrorResponse.of(401, "INVALID_CREDENTIALS", msg));
            }
        };
    }

    @PostMapping("/logout")
    public ResponseEntity<AuthStatusResponse> logout() {
        ResponseCookie cleared = buildSessionCookie("", 0L);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cleared.toString())
                .body(new AuthStatusResponse(authProperties.isEnabled(), false, null));
    }

    private ResponseCookie buildSessionCookie(String value, long maxAgeSeconds) {
        return ResponseCookie.from(authProperties.getCookieName(), value)
                .httpOnly(true)
                .secure(authProperties.isCookieSecure())
                .path("/")
                .sameSite("Lax")
                .maxAge(maxAgeSeconds)
                .build();
    }

    private String resolveClientIp(HttpServletRequest request) {
        if (authProperties.isTrustProxyHeaders()) {
            String cfIp = request.getHeader("CF-Connecting-IP");
            if (cfIp != null && !cfIp.isBlank()) {
                return cfIp.trim();
            }
            String forwardedFor = request.getHeader("X-Forwarded-For");
            if (forwardedFor != null && !forwardedFor.isBlank()) {
                String firstHop = forwardedFor.split(",")[0].trim();
                if (!firstHop.isEmpty()) {
                    return firstHop;
                }
            }
        }
        return request.getRemoteAddr();
    }

    private static String extractCookieValue(HttpServletRequest request, String cookieName) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (cookieName.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }
}
