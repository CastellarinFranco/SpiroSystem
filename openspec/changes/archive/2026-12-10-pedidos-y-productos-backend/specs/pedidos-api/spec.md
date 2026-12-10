# Spec Delta — pedidos-api

## Purpose

Defines the REST API behavior for multi-product order management, quote-pending creation without prices, automatic editable delivery dates, overridable commercial rules returning HTTP 422, independent product status tracking, quick operational filters, delivery, cancellation, and logical deletion.

## ADDED Requirements

### Requirement: Multi-product order creation with quote-pending support
The backend SHALL allow creating an active order for an active client with one or more products (`modeloId` optional), permitting `SOLICITADO` status with `null` unit prices and `null` total amount, auto-calculating `montoTotal` when all active items are priced, and auto-assigning a unique `numeroPedido`.

#### Scenario: Order created in quote-pending state without prices
- **WHEN** `POST /api/v1/pedidos` receives an active `clienteId` and at least one product with `precioUnitario: null` and `estado: SOLICITADO`
- **THEN** the service persists the order and items with `montoTotal: null`, assigns the next correlative `numeroPedido`, and returns HTTP `201`

#### Scenario: Total amount auto-calculated or manually overridden
- **WHEN** `POST /api/v1/pedidos` or `PUT /api/v1/pedidos/{id}` includes priced products
- **THEN** the service computes `montoTotal` as the sum of `cantidad * precioUnitario` when `montoTotal` is omitted, or preserves an explicit manual `montoTotal` when provided

#### Scenario: Duplicate order number rejected
- **WHEN** `POST /api/v1/pedidos` specifies a `numeroPedido` that already exists
- **THEN** the service rejects the request with HTTP `409 Conflict`

### Requirement: Automatic editable delivery date and 7-to-30-day rule
The backend SHALL calculate a default `fechaEstimada` of `fechaBase + 14 days` when entering production without an explicit date, and SHALL enforce the 7-to-30-day delivery window unless `excepcionPlazo` is explicitly confirmed.

#### Scenario: Default estimated date calculated as base date plus 14 days
- **WHEN** an order enters `PENDIENTE_IMPRESION` with `fechaSenado` set and `fechaEstimada` omitted
- **THEN** the service sets `fechaEstimada` to `fechaSenado + 14 days`

#### Scenario: Estimated date outside 7-to-30-day window requires explicit exception
- **WHEN** an order sets `fechaEstimada` fewer than 7 days or more than 30 days after the base date with `excepcionPlazo` false
- **THEN** the service rejects the operation with HTTP `422`, rule code `RN-PE-04`, and `confirmationField: "excepcionPlazo"`, and succeeds persisting `excepcionPlazo: true` when explicitly confirmed

### Requirement: Flexible 50 percent deposit rule for production
The backend SHALL require paid or deposit amount to be at least 50 percent of `montoTotal` before placing an order into `PENDIENTE_IMPRESION` or `REALIZADO`, unless `excepcionSena` is explicitly confirmed.

#### Scenario: Production start with deposit under 50 percent blocked without exception
- **WHEN** an order attempts to create or transition into `PENDIENTE_IMPRESION` with `montoTotal` missing or paid amount below 50 percent of `montoTotal` and `excepcionSena` false
- **THEN** the service responds with HTTP `422`, rule code `RN-PE-03`, and `confirmationField: "excepcionSena"`

#### Scenario: Production start succeeds when deposit exception is confirmed
- **WHEN** the same operation is submitted with `excepcionSena: true` and optional `notasExcepcion`
- **THEN** the service accepts the transition, stores `excepcionSena: true`, and returns the updated order

### Requirement: Flexible paid-in-full delivery rule
The backend SHALL require `montoTotal` to be defined and `montoPagado >= montoTotal` when marking an order as `ENTREGADO` via `PATCH /api/v1/pedidos/{id}/entregar`, unless `excepcionEntrega` is explicitly confirmed.

#### Scenario: Delivery with pending balance requires explicit exception
- **WHEN** `PATCH /api/v1/pedidos/{id}/entregar` is called on an active non-canceled order with unpaid balance or `null` total and `excepcionEntrega` false
- **THEN** the service rejects the delivery with HTTP `422`, rule code `RN-PE-05`, and `confirmationField: "excepcionEntrega"`

#### Scenario: Delivery succeeds when paid in full or exception confirmed
- **WHEN** `PATCH /api/v1/pedidos/{id}/entregar` is called on a paid-in-full order or with `excepcionEntrega: true`
- **THEN** the service updates `estado` to `ENTREGADO`, sets `fechaEntregado`, persists `excepcionEntrega`, and returns HTTP `200`

### Requirement: Independent product progress and order auto-completion
The backend SHALL allow updating each active product's status independently and SHALL advance the parent order from `SOLICITADO` or `PENDIENTE_IMPRESION` to `REALIZADO` once all active non-canceled products reach `REALIZADO`.

#### Scenario: Completing final active product promotes order to REALIZADO
- **WHEN** `PATCH /api/v1/pedidos/{pedidoId}/productos/{productoId}/estado` marks the last active non-canceled product as `REALIZADO`
- **THEN** the service updates the product state and promotes the parent order's `estado` to `REALIZADO`

### Requirement: Quick operational filters, cancellation, and logical deletion
The backend SHALL list active orders supporting quick filters (`EN_CONSULTA`, `POR_IMPRIMIR`, `SALDO_PENDIENTE`, `ENTREGAS_SEMANA`, `ATRASADOS`), allow operational cancellation, and enforce logical deletion without physical SQL `DELETE`.

#### Scenario: Quick filters return matching active orders
- **WHEN** a client requests `GET /api/v1/pedidos` with optional `estado`, `clienteId`, `q`, or `filtro`
- **THEN** the service returns HTTP `200` with matching `activo = TRUE` orders including computed `saldoPendiente`

#### Scenario: Operational cancellation and logical deletion preserve history
- **WHEN** `PATCH /api/v1/pedidos/{id}/cancelar` is called, the order and active items transition to `CANCELADO` keeping `activo = TRUE`; and when `DELETE /api/v1/pedidos/{id}` is called, the order and its items are marked `activo = FALSE`, `deleted_at` populated, and `estado = CANCELADO` returning HTTP `204`
- **THEN** no physical SQL `DELETE` is executed and soft-deleted orders are excluded from active queries
