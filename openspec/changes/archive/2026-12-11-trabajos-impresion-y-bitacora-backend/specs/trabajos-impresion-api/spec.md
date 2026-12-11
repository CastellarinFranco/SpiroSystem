# Spec Delta — trabajos-impresion-api

## Purpose

Defines the REST API behavior for managing print jobs tied to active order items without a failed status, synchronizing item and parent order progress, logically deleting jobs, and querying a consolidated technical print log per 3D model.

## ADDED Requirements

### Requirement: Print job creation tied to active order items
The backend SHALL allow creating print jobs via `POST /api/v1/trabajos-impresion` linked to an active non-canceled, non-delivered `pedidoProductoId` in `PENDIENTE`, `IMPRIMIENDO`, or `IMPRESO` status (never `FALLIDO`), keeping technical fields optional and rejecting non-positive filament/hours or non-HTTP(S) photo URLs with HTTP `400`.

#### Scenario: Print job created with optional technical parameters omitted
- **WHEN** `POST /api/v1/trabajos-impresion` receives an active `PENDIENTE_IMPRESION` `pedidoProductoId` with `estado: IMPRIMIENDO` and omitted filament, grams, hours, notes, and photo URL
- **THEN** the service persists the active print job with `fechaInicio` populated, updates the item to `IMPRIMIENDO`, and returns HTTP `201`

#### Scenario: Missing item or canceled/delivered order is rejected
- **WHEN** `POST /api/v1/trabajos-impresion` targets a missing/inactive `pedidoProductoId` or an item belonging to a `CANCELADO` or `ENTREGADO` order
- **THEN** the service responds with HTTP `404` when the item is missing or inactive, and HTTP `400` when the item or order is `CANCELADO` or `ENTREGADO`

### Requirement: Print job status transitions and item/order synchronization
The backend SHALL update print jobs via `PATCH /api/v1/trabajos-impresion/{id}`, advancing `pedidoProducto` to `REALIZADO` and promoting eligible parent orders to `REALIZADO` (enforcing the 50% deposit rule if `SOLICITADO`) on `IMPRESO`, or returning the item to `PENDIENTE_IMPRESION` with optional `PROBLEMA_DETECTADO` notes on `PENDIENTE`.

#### Scenario: Completing final print job promotes item and parent order to REALIZADO
- **WHEN** `PATCH /api/v1/trabajos-impresion/{id}` sets `estado: IMPRESO` and `resultadoBitacora: BIEN` on the last active non-canceled item of a `PENDIENTE_IMPRESION` order
- **THEN** the service sets `fechaFin`, updates the item to `REALIZADO`, promotes the parent order to `REALIZADO`, and returns HTTP `200`

#### Scenario: Print issue returns job to PENDIENTE without FALLIDO status
- **WHEN** `PATCH /api/v1/trabajos-impresion/{id}` returns an active job to `PENDIENTE` with `resultadoBitacora: PROBLEMA_DETECTADO` and optional `notasTecnicas`
- **THEN** the service clears `fechaFin`, reverts the item to `PENDIENTE_IMPRESION`, preserves the technical note for the model log, and returns HTTP `200`

### Requirement: Operational print queue listing, detail lookup, and logical deletion
The backend SHALL list active print jobs via `GET /api/v1/trabajos-impresion` ordered by parent order `fechaEstimada ASC NULLS LAST, createdAt ASC` with optional `estado`, `pedidoId`, and `modeloId` filters, return detail via `GET /api/v1/trabajos-impresion/{id}`, and perform soft deletion via `DELETE /api/v1/trabajos-impresion/{id}` (`204`).

#### Scenario: Queue listing filters active jobs and excludes soft-deleted rows
- **WHEN** `GET /api/v1/trabajos-impresion?estado=PENDIENTE` is requested while active and soft-deleted jobs exist
- **THEN** the service returns HTTP `200` with matching active jobs ordered by `fechaEstimada` ascending and excludes soft-deleted jobs

#### Scenario: Logical deletion marks job inactive without physical DELETE
- **WHEN** `DELETE /api/v1/trabajos-impresion/{id}` is called for an active job (or returns `404` if missing)
- **THEN** the service sets `activo = FALSE` and `deleted_at` without executing SQL `DELETE` and returns HTTP `204`

### Requirement: Consolidated technical print log per 3D model
The backend SHALL expose `GET /api/v1/modelos/{id}/bitacora` returning active print jobs linked to `pedido_productos` of that active model in reverse chronological order, supporting optional `resultado` filtering (`BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`) and returning HTTP `404` when the model is missing or inactive.

#### Scenario: Model log returns reverse-chronological print entries with optional result filter
- **WHEN** `GET /api/v1/modelos/{id}/bitacora?resultado=PROBLEMA_DETECTADO` is requested for an active model
- **THEN** the service returns HTTP `200` with matching active print log entries including order/item context, filament, grams, hours, notes, and dates ordered newest first
