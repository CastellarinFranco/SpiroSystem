package com.spirosystem.config;

import org.junit.jupiter.api.Test;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class CorsConfigTest {

    private static class TestCorsRegistry extends CorsRegistry {
        Map<String, CorsConfiguration> getMappings() {
            return super.getCorsConfigurations();
        }
    }

    @Test
    void stripsTrailingSlashesAndIgnoresBlankOrigins() {
        CorsConfig config = new CorsConfig(" https://spiro.example.com/// , , http://localhost:5173/ ");
        TestCorsRegistry registry = new TestCorsRegistry();

        config.addCorsMappings(registry);

        CorsConfiguration cors = registry.getMappings().get("/api/**");
        assertThat(cors).isNotNull();
        assertThat(cors.getAllowedOrigins())
                .containsExactly("https://spiro.example.com", "http://localhost:5173");
    }

    @Test
    void fallsBackToLocalhostWhenAllOriginsAreBlankOrSlashes() {
        CorsConfig config = new CorsConfig("  , /// ");
        TestCorsRegistry registry = new TestCorsRegistry();

        config.addCorsMappings(registry);

        CorsConfiguration cors = registry.getMappings().get("/api/**");
        assertThat(cors).isNotNull();
        assertThat(cors.getAllowedOrigins()).containsExactly("http://localhost:5173");
    }
}
