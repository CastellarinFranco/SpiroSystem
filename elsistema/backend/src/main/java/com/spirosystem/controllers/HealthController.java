package com.spirosystem.controllers;

import com.spirosystem.dto.HealthResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.sql.Connection;

@Slf4j
@RestController
@RequestMapping("/api/v1/health")
@RequiredArgsConstructor
public class HealthController {

    private final DataSource dataSource;

    @GetMapping
    public ResponseEntity<HealthResponse> checkHealth() {
        try (Connection conn = dataSource.getConnection()) {
            if (conn != null && conn.isValid(2)) {
                return ResponseEntity.ok(new HealthResponse("UP", "spiro-system"));
            }
            log.warn("Health check: database connection reported invalid");
        } catch (Exception ex) {
            log.warn("Health check: database connectivity check failed: {}", ex.getMessage());
        }
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(new HealthResponse("DOWN", "spiro-system"));
    }
}
