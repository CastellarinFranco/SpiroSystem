package com.spirosystem.config;

import org.junit.jupiter.api.Test;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CorsConfigTest {

    private static class TestCorsRegistry extends CorsRegistry {
        Map<String, CorsConfiguration> getMappings() {
            return super.getCorsConfigurations();
        }
    }

    @Test
    void stripsTrailingSlashesAndIgnoresBlankOrigins() {
        CorsConfig config = new CorsConfig(" https://spiro.example.com/// , , http://localhost:5173/ ", false);
        TestCorsRegistry registry = new TestCorsRegistry();

        config.addCorsMappings(registry);

        CorsConfiguration cors = registry.getMappings().get("/api/**");
        assertThat(cors).isNotNull();
        assertThat(cors.getAllowedOrigins())
                .containsExactly("https://spiro.example.com", "http://localhost:5173");
        assertThat(cors.getAllowCredentials()).isTrue();
    }

    @Test
    void fallsBackToLocalhostWhenAllOriginsAreBlankOrSlashes() {
        CorsConfig config = new CorsConfig("  , /// ", false);
        TestCorsRegistry registry = new TestCorsRegistry();

        config.addCorsMappings(registry);

        CorsConfiguration cors = registry.getMappings().get("/api/**");
        assertThat(cors).isNotNull();
        assertThat(cors.getAllowedOrigins()).containsExactly("http://localhost:5173");
        assertThat(cors.getAllowCredentials()).isTrue();
    }

    @Test
    void rejectsWildcardOriginWhenAuthIsEnabled() {
        assertThatThrownBy(() -> new CorsConfig("*", true))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("CORS_ALLOWED_ORIGIN");
    }
}
