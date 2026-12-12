# Proposal — `reportes-operativos-y-comerciales` (`C-09`)

## Why

Con los módulos transaccionales de Clientes, Modelos, Pedidos, Pagos y Trabajos de Impresión ya operativos, el operador necesita visibilidad consolidada del negocio en un único tablero: identificar clientes frecuentes y modelos más vendidos por período, priorizar los ítems pendientes de impresión por urgencia y hacer seguimiento de saldos pendientes (incluidos pedidos entregados bajo excepción).

## What Changes

- Implementar la API REST de reportes en `elsistema/backend/` (`/api/v1/reportes`) sin modificar el esquema Flyway de 6 tablas:
  - `GET /api/v1/reportes/clientes-frecuentes`: ranking de clientes activos por cantidad de pedidos y facturación total en un rango de fechas opcional (`fechaDesde`, `fechaHasta`, `limit`), excluyendo pedidos cancelados e inactivos.
  - `GET /api/v1/reportes/modelos-mas-vendidos`: ranking histórico o acotado por fechas de modelos 3D activos según unidades vendidas, cantidad de pedidos e ingresos generados, excluyendo ítems/pedidos cancelados o inactivos.
  - `GET /api/v1/reportes/pendientes-impresion`: listado operativo de ítems activos pendientes de impresión (`PENDIENTE_IMPRESION` / `IMPRIMIENDO`) en pedidos vigentes (no cancelados ni entregados), ordenados por `fechaEstimada` ascendente con indicador de atraso.
  - `GET /api/v1/reportes/saldos-pendientes`: listado de pedidos activos no cancelados con saldo por cobrar (`montoTotal IS NULL` o `montoPagado < montoTotal`), diferenciando pedidos a cotizar y entregas con excepción.
- Implementar el módulo React + TypeScript `elsistema/frontend/src/features/reportes/` conectado al tab `Reportes` de `AppShell.tsx`, siguiendo la política `system-and-mockups` (`mockups/reportes.html` pendiente de aprobación antes de implementar).
- **Fuera de alcance**: exportación CSV/Excel o importación histórica (`C-10`), migraciones de base de datos y librerías externas de gráficos.

## Capabilities

### New Capabilities
- `reportes-api`: Endpoints REST de solo lectura para rankings comerciales (clientes frecuentes, modelos más vendidos) y tableros operativos (pendientes de impresión, saldos pendientes) sobre registros activos no cancelados.
- `reportes-ui`: Tablero React integrado en `AppShell` con tarjetas resumen, filtros de rango de fechas con presets rápidos y vistas tabulares claras para seguimiento comercial y operativo.

### Modified Capabilities
<!-- No se modifican requerimientos de los módulos transaccionales existentes. -->

## Impact

- **Backend (`elsistema/backend/src/main/java/com/spirosystem/`)**: nuevos DTOs de respuesta en `dto/`, `ReporteService`, `ReporteController`, métodos de consulta en `PedidoRepository` / `PedidoProductoRepository` (o agregación en servicio) y tests JUnit + `@WebMvcTest`.
- **Frontend (`elsistema/frontend/src/features/reportes/`)**: `types.ts`, `reportesApi.ts`, `ReportesView.tsx`, `ReportesView.css`, tests Vitest y conexión en `AppShell.tsx`.
- **Diseño (`openspec/changes/reportes-operativos-y-comerciales/mockups/reportes.html`)**: mockup HTML interactivo previo a `/opsx:apply`.
