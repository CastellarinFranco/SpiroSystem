package com.spirosystem.controllers;

import com.spirosystem.config.AuthProperties;
import com.spirosystem.config.AuthSessionFilter;
import com.spirosystem.exceptions.GlobalExceptionHandler;
import com.spirosystem.services.AuthService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.Optional;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AuthController.class)
@Import({AuthProperties.class, AuthSessionFilter.class, GlobalExceptionHandler.class})
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "app.auth.enabled=true",
        "app.auth.password=ClaveTest2026!",
        "app.auth.token-secret=super-secreto-spiro-2026-de-al-menos-32-chars",
        "app.auth.cookie-secure=true",
        "app.auth.trust-proxy-headers=true"
})
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AuthService authService;

    @Test
    void statusReturnsUnauthenticatedWhenCookieMissing() throws Exception {
        when(authService.isAuthEnabled()).thenReturn(true);

        mockMvc.perform(get("/api/v1/auth/status"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.authEnabled").value(true))
                .andExpect(jsonPath("$.authenticated").value(false));
    }

    @Test
    void statusReturnsAuthenticatedWhenSessionCookieValid() throws Exception {
        Instant exp = Instant.parse("2026-12-27T18:00:00Z");
        when(authService.isAuthEnabled()).thenReturn(true);
        when(authService.verifySessionToken("valid-token")).thenReturn(Optional.of(exp));

        mockMvc.perform(get("/api/v1/auth/status").cookie(new Cookie("spiro_session", "valid-token")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authEnabled").value(true))
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.expiresAt").value("2026-12-27T18:00:00Z"));
    }

    @Test
    void loginSetsHttpOnly24hCookieOnValidPassword() throws Exception {
        Instant exp = Instant.parse("2026-12-27T18:00:00Z");
        when(authService.isAuthEnabled()).thenReturn(true);
        when(authService.login("ClaveTest2026!", "198.51.100.77"))
                .thenReturn(new AuthService.LoginOutcome(AuthService.LoginStatus.SUCCESS, "signed.token", exp, 5, 0));

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("CF-Connecting-IP", "198.51.100.77")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"ClaveTest2026!\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("spiro_session=signed.token")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Secure")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Lax")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=86400")))
                .andExpect(jsonPath("$.authenticated").value(true));

        verify(authService).login("ClaveTest2026!", "198.51.100.77");
    }

    @Test
    void loginReturns401OnInvalidPassword() throws Exception {
        when(authService.isAuthEnabled()).thenReturn(true);
        when(authService.login("wrong", "203.0.113.50"))
                .thenReturn(new AuthService.LoginOutcome(AuthService.LoginStatus.INVALID_CREDENTIALS, null, null, 3, 0));

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-Forwarded-For", "203.0.113.50, 10.0.0.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                .andExpect(jsonPath("$.message").value(containsString("3 intentos")));
    }

    @Test
    void loginReturns429WithRetryAfterWhenLockedOut() throws Exception {
        when(authService.isAuthEnabled()).thenReturn(true);
        when(authService.login("wrong", "203.0.113.99"))
                .thenReturn(new AuthService.LoginOutcome(AuthService.LoginStatus.LOCKED_OUT, null, null, 0, 840));

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("CF-Connecting-IP", "203.0.113.99")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"wrong\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "840"))
                .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
    }

    @Test
    void logoutClearsCookieWithMaxAgeZero() throws Exception {
        mockMvc.perform(post("/api/v1/auth/logout"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("spiro_session=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")))
                .andExpect(jsonPath("$.authenticated").value(false));
    }
}
