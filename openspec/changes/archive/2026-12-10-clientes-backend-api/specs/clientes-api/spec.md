# Spec Delta — clientes-api

## Purpose

Defines the REST API behavior, identity normalization, active contact uniqueness, order summary lookup, and protected logical deletion rules for SpiroSystem's lightweight client directory.

## ADDED Requirements

### Requirement: Lightweight client registration and editing
The backend SHALL allow creating and updating clients with at least `nombreCompleto` or `apodo` non-blank, optional independent `whatsapp` (plain text) and `instagram` fields, and zero DNI or email attributes.

#### Scenario: Valid client creation with nickname only
- **WHEN** a request is sent to `POST /api/v1/clientes` with `apodo` informed and blank `nombreCompleto`, `whatsapp`, and `instagram`
- **THEN** the service persists the client with trimmed values, converts blank optional strings to `null`, and returns HTTP `201` with the created client payload

#### Scenario: Blank identity rejected on create or update
- **WHEN** a request is sent to `POST /api/v1/clientes` or `PUT /api/v1/clientes/{id}` with both `nombreCompleto` and `apodo` null or whitespace-only
- **THEN** the service rejects the request with HTTP `400` and validation error details without persisting changes

### Requirement: Active contact uniqueness enforcement
The backend SHALL reject creating or updating an active client whose non-null `whatsapp` or case-insensitive `instagram` matches another active client (`activo = TRUE`), while allowing reuse of contacts from soft-deleted clients.

#### Scenario: Duplicate active WhatsApp or Instagram returns conflict
- **WHEN** a client creation or update supplies a `whatsapp` or `instagram` (ignoring case) already assigned to a different active client
- **THEN** the service rejects the operation with HTTP `409 Conflict` and a descriptive error message

#### Scenario: Updating a client preserves its own contacts
- **WHEN** `PUT /api/v1/clientes/{id}` updates a client keeping its own `whatsapp` or `instagram`
- **THEN** the uniqueness check excludes the client being updated and returns HTTP `200`

#### Scenario: Contact of soft-deleted client can be reused
- **WHEN** a new active client is registered with the `whatsapp` or `instagram` of a previously soft-deleted client (`activo = FALSE`)
- **THEN** the service accepts the registration and returns HTTP `201`

### Requirement: Active client listing, search, and detail summary
The backend SHALL list only active clients (`activo = TRUE`), support case-insensitive search by `nombreCompleto`, `apodo`, `whatsapp`, or `instagram`, and provide detail responses including aggregated active order count and total amount.

#### Scenario: Search filters active clients across all four fields
- **WHEN** a client requests `GET /api/v1/clientes?q={term}`
- **THEN** the service returns HTTP `200` with active clients matching `term` case-insensitively in `nombreCompleto`, `apodo`, `whatsapp`, or `instagram`, excluding soft-deleted clients

#### Scenario: Detail returns aggregated order summary or HTTP 404
- **WHEN** a client requests `GET /api/v1/clientes/{id}` for an active client
- **THEN** the service returns HTTP `200` with the client fields plus `cantidadPedidos` and `totalGastado` aggregated from active `pedidos` rows (or `0` and `0.00` when none exist), and returns HTTP `404` when the client does not exist or is inactive

### Requirement: Logical deletion with active-order protection
The backend SHALL perform soft deletion (`activo = FALSE`, `deleted_at` populated) on `DELETE /api/v1/clientes/{id}` without physical SQL deletion, and SHALL reject deletion with HTTP `409 Conflict` when the client has active in-progress orders.

#### Scenario: Client without active in-progress orders is soft-deleted
- **WHEN** `DELETE /api/v1/clientes/{id}` is called for an active client having no orders or only `ENTREGADO`/`CANCELADO` orders
- **THEN** the service marks `activo = FALSE` and sets `deleted_at`, preserves the row in `clientes`, and returns HTTP `204`

#### Scenario: Client with active in-progress order cannot be deleted
- **WHEN** `DELETE /api/v1/clientes/{id}` is called for an active client that has at least one active row in `pedidos` with `estado` not in `('ENTREGADO', 'CANCELADO')`
- **THEN** the service rejects the operation with HTTP `409 Conflict` and keeps the client active
