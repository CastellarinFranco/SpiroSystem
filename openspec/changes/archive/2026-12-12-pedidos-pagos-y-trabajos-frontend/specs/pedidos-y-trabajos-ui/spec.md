# Spec Delta — pedidos-y-trabajos-ui

## Purpose

Defines the React UI behavior for managing multi-product orders, client/model linking modals, deposit/payment tracking, commercial exception confirmations, and the print job queue linked to model technical logs.

## ADDED Requirements

### Requirement: Filterable order directory with Cambiar estado modal and expandable master-detail
The frontend SHALL display active orders at full width with quick-filter pills, structured filters, separate `Seña` and `Total` columns, row buttons matching Clients (`Ver`, `Cambiar estado`, `Editar`), and a wide `Cambiar estado` modal limited to progress states (`Solicitado` → `Pendiente de impresión` → `Realizado`), plus `Abonó total`, `Volver a pendiente`, and `Cancelar pedido` (only while `Solicitado` or `Pendiente de impresión`; a `Realizado` order can no longer be cancelled).

#### Scenario: Operator opens Cambiar estado modal from the orders list and confirms a restricted transition
- **WHEN** the operator clicks `Cambiar estado` on an order row and picks a transition
- **THEN** the modal shows an explicit confirmation step (warning when passing to printing without deposit or with deposit below 50%, or when cancelling) and applies the transition upon confirmation, without offering delivery inside this modal

### Requirement: Independent Entregado checkbox that concludes the order with confirmation
The frontend SHALL show an `Entregado` checkbox column in the orders list (and in the detail panel) independent from the progress states; checking it SHALL open a confirmation popup asking whether to finalize the order, and SHALL warn and request an optional exception reason when the order still has an unpaid balance, an undefined total, or is not yet `Realizado`.

#### Scenario: Operator checks Entregado on a fully paid Realizado order
- **WHEN** the operator checks `Entregado` on an order in `Realizado` with `Saldo = $ 0,00`
- **THEN** the UI asks `¿Querés dar por finalizado el pedido?` and, upon confirmation, marks it as `Entregado (finalizado)` with a locked checked box

#### Scenario: Operator checks Entregado before the total is paid
- **WHEN** the operator checks `Entregado` on an order that still has an unpaid balance (for example a relative who will pay later)
- **THEN** the UI warns about the pending balance, asks `¿Seguro que querés dar por finalizado ... antes de que se abone el total?`, accepts an optional reason, and on confirmation finalizes the order flagged as an exception

#### Scenario: Operator switches quick views and expands an order detail panel
- **WHEN** the operator clicks a quick-view pill such as `Con saldo pendiente` and selects an order row
- **THEN** the UI requests `GET /api/v1/pedidos?filtro=SALDO_PENDIENTE`, fetches `GET /api/v1/pedidos/{id}` and `GET /api/v1/pedidos/{id}/pagos`, expands the detail panel symmetrically, and collapses back to full width on close

#### Scenario: Operator cancels or deletes an order
- **WHEN** the operator confirms `Cancelar pedido` inside `Cambiar estado` (`PATCH /api/v1/pedidos/{id}/cancelar`) or confirms `Eliminar` from the detail panel (`DELETE /api/v1/pedidos/{id}`)
- **THEN** cancellation updates the row with a red `Cancelado` badge and deletion removes the order cleanly without exposing technical jargon

### Requirement: Dedicated multi-product order page with client/model pickers and exception confirmation
The frontend SHALL create and edit multi-product orders in a dedicated full-page view (`Volver a pedidos`, `Guardar pedido` / `Guardar cambios` / `Cancelar`) instead of a modal, with `Buscar cliente` and `+ Nuevo cliente` (reusing `ClienteFormModal`), optional model picking per item, clearly labeled and separated product fields (`Producto / descripción`, `Cantidad`, `Precio unitario ($)`, `Subtotal`), editable `+14 días` delivery date, and confirmation modals for server exception warnings.

#### Scenario: Operator creates a new client inline from an order draft and links it automatically
- **WHEN** the operator opens `Nuevo pedido`, clicks `+ Nuevo cliente`, fills the client modal, and saves
- **THEN** the UI closes the client modal, automatically binds the newly created client to the order draft, and preserves all entered order items

#### Scenario: Backend commercial rule warning triggers an explicit exception confirmation modal
- **WHEN** saving an order (`POST`/`PUT`) or marking delivery (`PATCH /entregar`) returns an exception confirmation error (`confirmationField` such as `excepcionSena`, `excepcionPlazo`, or `excepcionEntrega`)
- **THEN** the UI opens an explicit confirmation modal showing the warning and optional reason field, and upon confirmation resubmits with the corresponding exception flag enabled

### Requirement: Automatic order state derivation from initial payment options and deposit cap
The frontend SHALL display live `Total estimado` and `Seña sugerida (50%)` in the order form without a manual initial-status selector, deriving the initial state automatically from two mutually exclusive opt-in checkboxes (`Abonó seña` and `Abonó total`, both unchecked by default): neither checked saves the order in `Solicitado` with no payments, while either checked saves it in `Pendiente de impresión`, blocking any deposit exceeding the order total.

#### Scenario: Operator creates a new order with neither checkbox checked
- **WHEN** the operator enters products with `Cantidad` and `Precio unitario` on the `Nuevo pedido` page and leaves both `Abonó seña` and `Abonó total` unchecked
- **THEN** the page displays `Estado automático: Solicitado`, `Total estimado`, and `Seña sugerida (50%)` live, saves the order in `Solicitado` with `Pagado = $ 0,00` and `Saldo = Total`, and returns to the orders view with the saved order selected

#### Scenario: Operator checks Abonó total or Abonó seña on creation
- **WHEN** the operator checks `Abonó seña` (entering an amount at most the order total) or checks `Abonó total` (recording 100% of the total with `Saldo = $ 0,00`)
- **THEN** the page shows `Estado automático: Pendiente de impresión` and creates the order directly in `Pendiente de impresión` with the corresponding initial payment

#### Scenario: Initial deposit exceeding order total is blocked before submission
- **WHEN** the operator checks `Abonó seña` and enters an amount greater than the computed order total
- **THEN** the UI shows an inline validation error and prevents submitting the order until the deposit is corrected to at most the order total

### Requirement: Order payment tracking, balance recalculation, and automatic promotion from Solicitado
The frontend SHALL allow settling payments (`Abonó seña` / `Abonó total` inside `Cambiar estado`, plus `+ Registrar pago` and payment cancellation in the detail panel, blocking amounts greater than the remaining balance when total is defined), automatically promoting `Solicitado` orders and their items to `Pendiente de impresión` whenever a `SENA` or `TOTAL` payment is recorded.

#### Scenario: Recording a deposit or full payment on a Solicitado order promotes it automatically to Pendiente de impresión
- **WHEN** the operator chooses `Abonó seña` or `Abonó total` inside `Cambiar estado` (or registers a `SENA`/`TOTAL` payment) on an order currently in `Solicitado`
- **THEN** the UI records the payment, updates `Pagado`, `Saldo`, and `Medio de pago`, and automatically transitions the order to `Pendiente de impresión` (warning for exception confirmation if the deposit is below 50% or the total is undefined)

#### Scenario: Registering a payment updates order balance and shows Mixto when methods differ
- **WHEN** the operator submits a valid payment in the `Registrar pago` modal (`POST /api/v1/pedidos/{id}/pagos`)
- **THEN** the payment list, `Pagado`, `Saldo`, and `Medio de pago` refresh immediately from the backend response

### Requirement: Print job queue ordered by delivery date with technical log and model history
The frontend SHALL display print jobs sorted by `fechaEstimada` and filterable by state (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`), expand job details to run state transitions (`Iniciar impresión`, `Marcar impreso`, `Volver a pendiente`), edit optional technical fields (filament, grams, hours, result `BIEN`/`CON_DETALLES`/`PROBLEMA_DETECTADO`, notes), and inspect the linked model's read-only technical log.

#### Scenario: Operator transitions a print job and records technical notes without losing work on retry
- **WHEN** the operator opens a print job, records technical notes or `PROBLEMA_DETECTADO`, and selects `Volver a pendiente` (`PATCH /api/v1/trabajos-impresion/{id}`)
- **THEN** the job returns to `PENDIENTE` while preserving the saved technical log entry in the linked model's bitácora
