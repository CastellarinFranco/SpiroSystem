# Spec Delta — pagos-api

## Purpose

Defines the REST API behavior for registering, listing, and logically voiding order deposits and payments, ensuring transactional recalculation of parent order totals, consolidated payment method, and settlement dates.

## ADDED Requirements

### Requirement: Order payment registration and validation
The backend SHALL allow registering positive payments (`monto > 0`) on active non-canceled orders via `POST /api/v1/pedidos/{pedidoId}/pagos` with `tipo` (`SENA`, `PARCIAL`, `SALDO`, `TOTAL`) and individual `medioPago` restricted to `EFECTIVO` or `TRANSFERENCIA`.

#### Scenario: Valid deposit payment is created
- **WHEN** `POST /api/v1/pedidos/{pedidoId}/pagos` receives `tipo: SENA`, `monto > 0`, and `medioPago: EFECTIVO` for an active non-canceled order
- **THEN** the service persists the active payment defaulting `fechaPago` to today if omitted and returns HTTP `201` with the created payment payload

#### Scenario: Invalid amount, MIXTO payment method, or canceled order is rejected
- **WHEN** `POST /api/v1/pedidos/{pedidoId}/pagos` receives `monto <= 0`, `medioPago: MIXTO`, or targets a `CANCELADO` order
- **THEN** the service rejects the request with HTTP `400` without modifying the order

#### Scenario: Missing or soft-deleted order returns HTTP 404
- **WHEN** `GET` or `POST /api/v1/pedidos/{pedidoId}/pagos` targets a non-existent or soft-deleted order
- **THEN** the service responds with HTTP `404`

### Requirement: Transactional recalculation of parent order financials
The backend SHALL recalculate parent order `montoPagado`, `montoSena`, `fechaSenado`, `fechaEstimada` (default `+14 days` if missing on deposit), `fechaSaldado`, and consolidated `medioPago` (`EFECTIVO`, `TRANSFERENCIA`, `MIXTO`, or `null`) inside the same transaction whenever a payment is registered or logically voided.

#### Scenario: Deposit plus balance with different methods sets MIXTO and fechaSaldado
- **WHEN** an order with `montoTotal: 10000` receives a `SENA` of `5000` via `EFECTIVO` followed by a `SALDO` of `5000` via `TRANSFERENCIA`
- **THEN** the parent order updates to `montoSena: 5000`, `montoPagado: 10000`, `medioPago: MIXTO`, and populates `fechaSaldado`

#### Scenario: Registering a deposit auto-populates missing fechaEstimada
- **WHEN** a `SENA` payment is registered on an order whose `fechaEstimada` is `null`
- **THEN** the parent order sets `fechaSenado` to the earliest active deposit date and computes `fechaEstimada = fechaSenado + 14 days`

### Requirement: Active payment listing and logical voiding with recalculation
The backend SHALL list only active payments of an active order via `GET /api/v1/pedidos/{pedidoId}/pagos` and SHALL logically void a payment via `DELETE /api/v1/pedidos/{pedidoId}/pagos/{pagoId}` (`activo = FALSE`, `deleted_at` populated, HTTP `204`) without physical SQL deletion, recalculating the parent order immediately.

#### Scenario: Logical voiding removes payment from totals and clears fechaSaldado
- **WHEN** `DELETE /api/v1/pedidos/{pedidoId}/pagos/{pagoId}` voids the balance payment that had settled an order
- **THEN** the payment is marked `activo = FALSE` with `deleted_at` set, no physical SQL `DELETE` occurs, the parent order recalculates `montoPagado`, `medioPago`, and resets `fechaSaldado` to `null`, and the endpoint returns HTTP `204`

#### Scenario: Voiding a missing or mismatched payment returns HTTP 404
- **WHEN** `DELETE /api/v1/pedidos/{pedidoId}/pagos/{pagoId}` references a non-existent, inactive, or different-order payment
- **THEN** the service responds with HTTP `404`

### Requirement: Consistency between order lifecycle and payment records
The backend SHALL persist initial `pagos_pedido` rows whenever an order is created with `montoSena > 0` or `montoPagado > 0` via `POST /api/v1/pedidos`, SHALL preserve payment-derived order financials during `PUT /api/v1/pedidos/{id}` (recomputing or clearing `fechaSaldado` if `montoTotal` changes), and SHALL cascade soft deletion to active `pagos_pedido` rows when an order is logically deleted via `DELETE /api/v1/pedidos/{id}`.

#### Scenario: Initial deposit on order creation is backed by pagos_pedido
- **WHEN** `POST /api/v1/pedidos` creates an order with `montoSena > 0` and individual `medioPago` (`EFECTIVO` or `TRANSFERENCIA`)
- **THEN** the service persists the corresponding active `PagoPedido` row(s) in `pagos_pedido` inside the same transaction so subsequent `GET /pagos` and `POST /pagos` calls include the initial payment

#### Scenario: Logical deletion of an order soft-deletes its active payments
- **WHEN** `DELETE /api/v1/pedidos/{id}` logically deletes an order having active `pagos_pedido` rows
- **THEN** all active payments for that order are marked `activo = FALSE` with `deleted_at` populated without physical SQL deletion
