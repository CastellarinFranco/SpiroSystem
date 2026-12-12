# Spec Delta — reportes-api

## Purpose

Defines the read-only REST reporting endpoints for frequent clients, best-selling 3D models, pending print items ordered by delivery urgency, and orders with pending balances across active non-canceled records.

## ADDED Requirements

### Requirement: Frequent clients commercial ranking with date-range filter
The backend SHALL expose `GET /api/v1/reportes/clientes-frecuentes` accepting optional `fechaDesde`, `fechaHasta` (inclusive on `fechaSolicitado`), and `limit`, returning active clients with active non-canceled orders ordered by order count descending and total billed amount descending.

#### Scenario: Frequent clients filtered by valid date range
- **WHEN** a client requests `GET /api/v1/reportes/clientes-frecuentes?fechaDesde=2026-12-01&fechaHasta=2026-12-31`
- **THEN** the service returns HTTP `200` with each active client's order count, total billed amount (summing non-null order totals), total paid amount, and latest order date, excluding `activo = FALSE` and `CANCELADO` orders

#### Scenario: Invalid date range is rejected
- **WHEN** `fechaDesde` is later than `fechaHasta`
- **THEN** the service rejects the request with HTTP `400 Bad Request`

### Requirement: Best-selling 3D models ranking across active non-canceled items
The backend SHALL expose `GET /api/v1/reportes/modelos-mas-vendidos` accepting optional `fechaDesde`, `fechaHasta`, and `limit`, aggregating active non-canceled items linked to active models inside active non-canceled orders, ordered by units sold descending and generated revenue descending.

#### Scenario: Best-selling models aggregate units, orders, and revenue
- **WHEN** a client requests `GET /api/v1/reportes/modelos-mas-vendidos`
- **THEN** the service returns HTTP `200` with `modeloId`, `nombre`, `categoria`, `unidadesVendidas`, `cantidadPedidos`, and `ingresosGenerados` excluding canceled items, canceled orders, and soft-deleted records

### Requirement: Pending print items operational queue ordered by estimated delivery date
The backend SHALL expose `GET /api/v1/reportes/pendientes-impresion` listing active items in `PENDIENTE_IMPRESION` or `IMPRIMIENDO` belonging to active orders not in `CANCELADO` or `ENTREGADO`, ordered by `fechaEstimada` ascending with nulls last and flagging overdue items.

#### Scenario: Pending print items ordered by urgency and overdue flag
- **WHEN** a client requests `GET /api/v1/reportes/pendientes-impresion`
- **THEN** the service returns HTTP `200` with items sorted by `fechaEstimada ASC` (nulls last), `numeroPedido ASC`, including `atrasado = true` when `fechaEstimada` is earlier than today

### Requirement: Orders with pending balances including delivered exceptions and quote-pending orders
The backend SHALL expose `GET /api/v1/reportes/saldos-pendientes` listing active non-canceled orders where `montoTotal` is null or `montoPagado < montoTotal`, ordered by `fechaEstimada` ascending with nulls last.

#### Scenario: Pending balances include unpaid delivered exceptions and quote-pending orders
- **WHEN** a client requests `GET /api/v1/reportes/saldos-pendientes`
- **THEN** the service returns HTTP `200` with `saldoPendiente`, `aCotizar` (`montoTotal == null`), `excepcionEntrega`, and `estado`, excluding canceled orders and fully paid orders
