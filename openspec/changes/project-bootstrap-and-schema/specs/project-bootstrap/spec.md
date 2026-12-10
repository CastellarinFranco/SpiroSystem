# Spec Delta — project-bootstrap

## Purpose

Provides the base Spring Boot REST infrastructure, health verification endpoint, CORS policy, centralized error responses, and environment variable template required by all SpiroSystem backend modules.

## ADDED Requirements

### Requirement: Service health endpoint
The backend service SHALL expose an unauthenticated `GET /api/v1/health` endpoint reporting application readiness.

#### Scenario: Health check returns operational status
- **WHEN** a client sends `GET /api/v1/health` while the Spring Boot application is running
- **THEN** the server responds with HTTP `200` and JSON containing `status: "UP"` and `service: "spiro-system"`

### Requirement: Centralized uniform REST error responses
The backend service SHALL translate validation, conflict, missing resource, and overridable business rule errors into uniform JSON payloads without exposing stack traces.

#### Scenario: Validation failure returns HTTP 400
- **WHEN** a request fails Jakarta Bean Validation constraints (`@Valid`)
- **THEN** the server responds with HTTP `400`, an error code, a descriptive message, and field-level details

#### Scenario: Business rule warning returns HTTP 422
- **WHEN** a service raises a business rule exception requiring explicit manual override confirmation
- **THEN** the server responds with HTTP `422` and structured metadata identifying the rule and confirmation flag

### Requirement: Configurable CORS policy for local SPA
The backend service SHALL allow cross-origin HTTP requests from the configured frontend origin (`CORS_ALLOWED_ORIGIN`, defaulting to `http://localhost:5173`).

#### Scenario: Local Vite frontend origin is permitted
- **WHEN** the browser sends a preflight `OPTIONS` or API request from `http://localhost:5173`
- **THEN** the response includes CORS headers allowing `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` methods

### Requirement: Environment variable secret isolation
The repository SHALL supply a `.env.example` template at the project root and keep Neon database credentials parameterized via environment variables with zero hardcoded secrets.

#### Scenario: Database credentials read from environment
- **WHEN** the backend configuration resolves `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD`
- **THEN** connection settings are bound from environment variables without committing real credentials to version control
