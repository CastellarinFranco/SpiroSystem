# Spec Delta — reportes-ui

## Purpose

Defines the React Reports dashboard connected to the REST reporting endpoints, providing executive KPI cards, date-range filters for commercial rankings, and actionable operational tables for pending print items and unpaid balances.

## ADDED Requirements

### Requirement: Unified reports dashboard with executive KPIs and four navigable tabs
The frontend SHALL render a Reports module inside `AppShell` displaying four summary KPI cards (`Facturación del período`, `Saldos por cobrar`, `Ítems por imprimir`, `Pedidos atrasados`) and four tabs (`Clientes frecuentes`, `Modelos más vendidos`, `Pendientes de impresión`, `Saldos pendientes`).

#### Scenario: Operator opens Reportes tab and switches between report views
- **WHEN** the operator selects `Reportes` in `AppShell` and switches across the four report tabs
- **THEN** the dashboard loads the four report datasets cleanly without external chart dependencies, displays loading/empty/error-retry states, and shows natural Spanish copy without internal jargon

### Requirement: Date-range filtering with presets and ranking bars for commercial reports
The frontend SHALL provide `Desde` / `Hasta` date inputs and quick presets (`Últimos 30 días`, `Últimos 90 días`, `Este año`, `Todo el histórico`) for `Clientes frecuentes` and `Modelos más vendidos`, validating that `Desde` is not after `Hasta` before requesting the backend.

#### Scenario: Operator applies a date preset or invalid date range
- **WHEN** the operator selects `Últimos 30 días`
- **THEN** the UI requests both commercial ranking endpoints with the computed `fechaDesde`/`fechaHasta` query parameters and renders ranking positions with proportional visual bars; and if `Desde > Hasta`, the UI shows an inline alert without calling the API

### Requirement: Actionable operational tables for pending production and unpaid balances
The frontend SHALL display `Pendientes de impresión` sorted by delivery urgency with overdue indicators, and `Saldos pendientes` highlighting `A cotizar` orders and `Excepción aplicada` badges for orders already delivered with unpaid balances.

#### Scenario: Operational tables distinguish overdue print items and exception balances
- **WHEN** `Pendientes de impresión` contains items past `fechaEstimada` or `Saldos pendientes` contains delivered orders with pending balance or null total
- **THEN** the UI highlights overdue dates in red, renders `A cotizar` for undefined totals, and shows an `Excepción aplicada` badge where `excepcionEntrega` is true
