# Spec Delta — pedidos-y-trabajos-ui

## Purpose

Defines the React UI behavior for managing multi-product orders, client/model linking modals, deposit/payment tracking, commercial exception confirmations, and the print job queue linked to model technical logs.

## ADDED Requirements

### Requirement: Filterable order directory with quick views and expandable master-detail
The frontend SHALL display active orders at full width with quick-filter pills (`Todos`, `Solicitados`, `Por imprimir`, `Con saldo pendiente`, `Entregas de la semana`, `Atrasados`), structured filters, separate `Seña` and `Total` columns, red `Cancelado` badges, and symmetric expandable detail showing financial KPIs, per-item status controls, payment history, and lifecycle actions.

#### Scenario: Operator switches quick views and expands an order detail panel
- **WHEN** the operator clicks a quick-view pill such as `Con saldo pendiente` and selects an order row
- **THEN** the UI requests `GET /api/v1/pedidos?filtro=SALDO_PENDIENTE`, fetches `GET /api/v1/pedidos/{id}` and `GET /api/v1/pedidos/{id}/pagos`, expands the detail panel symmetrically, and collapses back to full width on close

#### Scenario: Operator cancels or deletes an order from its detail panel
- **WHEN** the operator clicks `Cancelar pedido` (`PATCH /api/v1/pedidos/{id}/cancelar`) or confirms `Eliminar` (`DELETE /api/v1/pedidos/{id}`)
- **THEN** cancellation updates the row with a red `Cancelado` badge and deletion removes the order cleanly without exposing technical jargon

### Requirement: Multi-product order modal with client/model pickers, quick creation, and exception confirmation
The frontend SHALL edit and create multi-product orders inside centered modals (`Guardar pedido` / `Guardar cambios` / `Cancelar`), providing a `Buscar cliente` modal and a `+ Nuevo cliente` shortcut reusing `ClienteFormModal`, optional model picker/creation per item, `A cotizar` support without unit prices, default `+14 días` editable delivery date, and confirmation dialogs for server exception warnings.

#### Scenario: Operator creates a new client inline from an order draft and links it automatically
- **WHEN** the operator opens `Nuevo pedido`, clicks `+ Nuevo cliente`, fills the client modal, and saves
- **THEN** the UI closes the client modal, automatically binds the newly created client to the order draft, and preserves all entered order items

#### Scenario: Backend commercial rule warning triggers an explicit exception confirmation modal
- **WHEN** saving an order (`POST`/`PUT`) or marking delivery (`PATCH /entregar`) returns an exception confirmation error (`confirmationField` such as `excepcionSena`, `excepcionPlazo`, or `excepcionEntrega`)
- **THEN** the UI opens an explicit confirmation modal showing the warning and optional reason field, and upon confirmation resubmits with the corresponding exception flag enabled

### Requirement: Order payment tracking and balance recalculation
The frontend SHALL allow registering payments (`SENA`, `PARCIAL`, `SALDO`, `TOTAL` via `EFECTIVO` or `TRANSFERENCIA`) and cancelling active payments via confirmation modal inside the order detail panel, refreshing the updated paid total, remaining balance, payment method (`Mixto` when mixed), and paid-off date.

#### Scenario: Registering a payment updates order balance and shows Mixto when methods differ
- **WHEN** the operator submits a valid payment in the `Registrar pago` modal (`POST /api/v1/pedidos/{id}/pagos`)
- **THEN** the payment list, `Pagado`, `Saldo`, and `Medio de pago` refresh immediately from the backend response

### Requirement: Print job queue ordered by delivery date with technical log and model history
The frontend SHALL display print jobs sorted by `fechaEstimada` and filterable by state (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`), expand job details to run state transitions (`Iniciar impresión`, `Marcar impreso`, `Volver a pendiente`), edit optional technical fields (filament, grams, hours, result `BIEN`/`CON_DETALLES`/`PROBLEMA_DETECTADO`, notes), and inspect the linked model's read-only technical log.

#### Scenario: Operator transitions a print job and records technical notes without losing work on retry
- **WHEN** the operator opens a print job, records technical notes or `PROBLEMA_DETECTADO`, and selects `Volver a pendiente` (`PATCH /api/v1/trabajos-impresion/{id}`)
- **THEN** the job returns to `PENDIENTE` while preserving the saved technical log entry in the linked model's bitácora
