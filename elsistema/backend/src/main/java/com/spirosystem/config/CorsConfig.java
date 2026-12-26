package com.spirosystem.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Arrays;

@Slf4j
@Configuration
public class CorsConfig implements WebMvcConfigurer {

    private final String[] allowedOrigins;

    public CorsConfig(
            @Value("${app.cors.allowed-origin:http://localhost:5173}") String allowedOrigin,
            @Value("${app.auth.enabled:false}") boolean authEnabled) {
        this.allowedOrigins = Arrays.stream(allowedOrigin.split(","))
                .map(origin -> origin.trim().replaceAll("/+$", ""))
                .filter(s -> !s.isEmpty())
                .toArray(String[]::new);
        if (Arrays.asList(this.allowedOrigins).contains("*")) {
            if (authEnabled) {
                throw new IllegalStateException(
                        "CORS_ALLOWED_ORIGIN no puede usar wildcard '*' cuando la autenticación está habilitada."
                );
            }
            log.warn("CORS configurado con wildcard '*'; restringi CORS_ALLOWED_ORIGINS en entornos no locales.");
        }
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(allowedOrigins.length > 0 ? allowedOrigins : new String[]{"http://localhost:5173"})
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .allowCredentials(true);
    }
}
