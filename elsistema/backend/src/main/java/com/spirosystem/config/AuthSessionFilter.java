package com.spirosystem.config;

import com.spirosystem.services.AuthService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Set;

/**
 * Filtro de sesión stateless y cabeceras HTTP defensivas para toda la API bajo /api/v1/**.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
@RequiredArgsConstructor
public class AuthSessionFilter extends OncePerRequestFilter {

    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/v1/health",
            "/api/v1/auth/status",
            "/api/v1/auth/login",
            "/api/v1/auth/logout"
    );

    private final ObjectProvider<AuthProperties> authPropertiesProvider;
    private final ObjectProvider<AuthService> authServiceProvider;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String path = request.getRequestURI();
        if (path != null && path.startsWith("/api/v1")) {
            applySecurityHeaders(response);
        }

        AuthProperties authProperties = authPropertiesProvider.getIfAvailable();
        if (authProperties == null || !authProperties.isEnabled() || isPublicRequest(request, path)) {
            filterChain.doFilter(request, response);
            return;
        }

        AuthService authService = authServiceProvider.getIfAvailable();
        if (authService == null) {
            writeUnauthorized(response, "Sesión no disponible. Iniciá sesión nuevamente.");
            return;
        }

        String token = extractCookieValue(request, authProperties.getCookieName());
        if (token == null || authService.verifySessionToken(token).isEmpty()) {
            writeUnauthorized(response, "Sesión expirada o no iniciada. Ingresá la clave de acceso.");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private static boolean isPublicRequest(HttpServletRequest request, String path) {
        if (HttpMethod.OPTIONS.matches(request.getMethod())) {
            return true;
        }
        if (path == null) {
            return false;
        }
        if (PUBLIC_PATHS.contains(path)) {
            return true;
        }
        return !path.startsWith("/api/v1/");
    }

    private static void applySecurityHeaders(HttpServletResponse response) {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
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

    private static void writeUnauthorized(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        String payload = "{\"timestamp\":\"" + Instant.now()
                + "\",\"status\":401,\"code\":\"UNAUTHORIZED\",\"message\":\""
                + escapeJson(message) + "\"}";
        response.getWriter().write(payload);
    }

    private static String escapeJson(String input) {
        return input.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
