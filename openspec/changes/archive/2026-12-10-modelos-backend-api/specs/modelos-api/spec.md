# Spec Delta — modelos-api

## Purpose

Defines the REST API contract, optional metadata normalization, catalog search and category filtering, and referential-safe logical deletion for SpiroSystem's 3D model library.

## ADDED Requirements

### Requirement: Lightweight 3D model registration and editing
The backend SHALL allow creating and updating 3D models with only `nombre` required, treating `categoria`, `urlOrigen`, `rutaArchivoLocal`, `urlPublicidadDrive`, and `notasTecnicas` as optional text fields without binary uploads.

#### Scenario: Minimal model creation with name only
- **WHEN** a request is sent to `POST /api/v1/modelos` with a non-blank `nombre` and null or whitespace-only optional fields
- **THEN** the service persists the model with trimmed `nombre`, normalizes blank optional fields to `null`, and returns HTTP `201` with the created model payload

#### Scenario: Blank name or malformed web URL is rejected
- **WHEN** a request is sent to `POST /api/v1/modelos` or `PUT /api/v1/modelos/{id}` with a blank `nombre` or a non-blank `urlOrigen` or `urlPublicidadDrive` not starting with `http://` or `https://`
- **THEN** the service rejects the request with HTTP `400` and validation error details without persisting changes

#### Scenario: Editing links and Windows local path succeeds
- **WHEN** `PUT /api/v1/modelos/{id}` updates an active model with valid `http(s)` links and a local file path such as `D:\Spiro\STL\dragon.stl`
- **THEN** the service saves the trimmed values and returns HTTP `200` with the updated model payload

### Requirement: Active catalog listing, filtering, and detail lookup
The backend SHALL list only active models (`activo = TRUE`) ordered alphabetically by `nombre`, supporting optional search (`q`) and category (`categoria`) filters, and SHALL return HTTP `404` for missing or soft-deleted models.

#### Scenario: Combined search and category filter excludes soft-deleted models
- **WHEN** a client requests `GET /api/v1/modelos?q={term}&categoria={cat}`
- **THEN** the service returns HTTP `200` with only active models matching `cat` case-insensitively and matching `term` case-insensitively in `nombre`, `categoria`, or `notasTecnicas`

#### Scenario: Detail lookup returns active model or HTTP 404
- **WHEN** a client requests `GET /api/v1/modelos/{id}`
- **THEN** the service returns HTTP `200` if the model exists and is active, or HTTP `404` if it does not exist or was soft-deleted

### Requirement: Referential-safe logical deletion of models
The backend SHALL perform soft deletion (`activo = FALSE`, `deleted_at` populated) on `DELETE /api/v1/modelos/{id}` without physical SQL deletion, preserving foreign-key integrity with `pedido_productos`.

#### Scenario: Model referenced by order items is safely soft-deleted
- **WHEN** `DELETE /api/v1/modelos/{id}` is called for an active model even if referenced by rows in `pedido_productos`
- **THEN** the service marks `activo = FALSE` and sets `deleted_at`, preserves the row in `modelos` and all `pedido_productos` references intact, excludes the model from active listings, and returns HTTP `204`

#### Scenario: Deleting missing or already inactive model returns HTTP 404
- **WHEN** `DELETE /api/v1/modelos/{id}` is called for a non-existent or already soft-deleted model
- **THEN** the service responds with HTTP `404`
