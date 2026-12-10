# Spec Delta — frontend-app-shell

## Purpose

Provides the initial React, TypeScript, and Vite application shell styled with Spiro's official design system tokens, module navigation, and backend connectivity indicator.

## ADDED Requirements

### Requirement: Official Spiro brand shell and navigation
The frontend SHALL render a responsive `AppShell` displaying Spiro's official header (`#4C182E` background, `#F0BB31` accent bar, official logo asset) and navigation items for `Pedidos`, `Clientes`, `Modelos`, `Trabajos`, `Reportes`, and `Migración`.

#### Scenario: Operator navigates between workspace sections
- **WHEN** the application loads on desktop or mobile viewports
- **THEN** all six operational module tabs are accessible without horizontal overflow and switching tabs updates the active workspace panel

### Requirement: Design token compliance without emojis
The frontend SHALL import the approved palette and typography rules from `design-system/tokens.css`, avoid `any` types in strict TypeScript, and contain zero emoji characters in UI markup.

#### Scenario: Production TypeScript build succeeds cleanly
- **WHEN** `npm run build` runs in `frontend/`
- **THEN** TypeScript compilation and Vite bundling complete with zero errors

### Requirement: Live API connectivity status indicator
The shell header SHALL query `GET /api/v1/health` and display whether the Spring Boot API is reachable or offline.

#### Scenario: Health check reflects backend availability
- **WHEN** `GET /api/v1/health` resolves with `status: "UP"`
- **THEN** the header status badge renders `API conectada`, and if the request fails it renders `API sin conexión` without crashing the UI
