# Spec Delta — clientes-y-modelos-ui

## Purpose

Defines the React UI behavior for managing clients with multi-field filters, expandable master-detail view, modal create/edit dialogs, and protected deletion, and for browsing the 3D model library with filters, clickable external links, clipboard path copy, modal editing, and reverse-chronological technical print logs.

## ADDED Requirements

### Requirement: Filterable client directory with expandable master-detail layout
The frontend SHALL display active clients in a full-width list by default with multi-field filters (name/nickname, WhatsApp, Instagram, contact channel, and sort order plus `Limpiar filtros`), and SHALL expand into a split master-detail view only when a client is selected, allowing the operator to collapse the detail panel back to full width.

#### Scenario: Client filters narrow the directory by WhatsApp, Instagram, or contact channel
- **WHEN** the operator enters a WhatsApp or Instagram filter, selects a contact channel filter, or clicks `Limpiar filtros`
- **THEN** the client table updates immediately to show matching clients (or a clean empty-filter state with `Limpiar filtros`) and reports the visible count

#### Scenario: Selecting a client expands the detail panel and closing restores full width
- **WHEN** the operator clicks a client row in the full-width table
- **THEN** the layout switches to a split master-detail view showing the selected client's summary KPIs (`cantidadPedidos`, `totalGastado`), notes, order history (`GET /api/v1/pedidos?clienteId={id}` with approved status badges), `Editar`, `Eliminar`, and a close control that collapses the panel back to full width

### Requirement: Modal client creation, editing, and protected deletion with natural UI copy
The frontend SHALL open centered pop-up modals for `Nuevo cliente`, `Editar cliente`, and `Eliminar` with explicit `Guardar cambios` / `Guardar cliente` and `Cancelar` actions, requiring at least `nombreCompleto` or `apodo` (zero DNI or email fields), discarding unsaved edits on cancel, and keeping UI text free of internal jargon or raw HTTP status codes.

#### Scenario: Cancelling the edit modal discards draft changes without mutating client state
- **WHEN** the operator opens `Editar cliente`, modifies fields in the modal, and clicks `Cancelar` (or closes the modal)
- **THEN** no `PUT /api/v1/clientes/{id}` request is sent and the client directory and detail panel retain the original saved values

#### Scenario: Saving valid edits or hitting a duplicate contact conflict inside the modal
- **WHEN** the operator clicks `Guardar cambios` in the client modal
- **THEN** if the backend succeeds, `PUT /api/v1/clientes/{id}` updates the client directory and detail panel; if the backend returns HTTP `400` or `409`, the modal stays open, preserves the entered draft values, and shows a clear human-readable error without raw HTTP status prefixes

#### Scenario: Deleting a client with in-progress orders surfaces conflict inside the confirmation modal
- **WHEN** the operator clicks `Eliminar`, confirms deletion inside the modal, and `DELETE /api/v1/clientes/{id}` responds with HTTP `409`
- **THEN** the UI keeps the client active and displays the blocking reason cleanly inside the confirmation dialog

### Requirement: Filterable 3D model catalog with external links, local path copy, and modal actions
The frontend SHALL render the active 3D model catalog at full width by default with filters by text (`q`), category (`categoria`), and resource availability, support centered modal creation/editing (`Guardar cambios` / `Cancelar`, requiring only `nombre`) and modal deletion, render clickable external links, and provide a `Copiar ruta` action for `rutaArchivoLocal`.

#### Scenario: Operator copies local file path and opens external model links
- **WHEN** a model has `urlOrigen`, `urlPublicidadDrive`, and `rutaArchivoLocal` and the operator clicks `Copiar ruta`
- **THEN** the UI copies `rutaArchivoLocal` to the clipboard with confirmation feedback and renders external links opening in a new tab (`target="_blank" rel="noopener noreferrer"`)

#### Scenario: Operator edits a model in a pop-up modal and cancels without saving
- **WHEN** the operator opens `Editar modelo` from the model list or detail panel, edits fields, and clicks `Cancelar`
- **THEN** no `PUT /api/v1/modelos/{id}` request is sent and the catalog preserves the previous model values

### Requirement: Expandable model detail panel with filterable technical print log
The frontend SHALL expand a selected model into a split detail panel showing permanent technical notes and the consolidated print log fetched from `GET /api/v1/modelos/{id}/bitacora`, allowing filtering by `Todos`, `BIEN`, `CON_DETALLES`, and `PROBLEMA_DETECTADO`, rendering missing optional parameters cleanly, collapsing back to full width when closed, and handling loading, empty, and error states.

#### Scenario: Operator filters the model print log by result status
- **WHEN** the operator selects `PROBLEMA_DETECTADO` in the model detail log filter
- **THEN** the UI requests `GET /api/v1/modelos/{id}/bitacora?resultado=PROBLEMA_DETECTADO` and renders matching entries newest first with safe fallbacks for omitted filament, grams, or hours
