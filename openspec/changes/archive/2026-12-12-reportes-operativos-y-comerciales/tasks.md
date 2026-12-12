# Tasks — `reportes-operativos-y-comerciales` (`C-09`)

## 1. Backend de Reportes (`/api/v1/reportes`, TDD)

- [x] 1.1 Crear `ClienteFrecuenteResponse`, `ModeloMasVendidoResponse`, `PendienteImpresionResponse`, `SaldoPendienteResponse` en `dto/`, `ReporteService` y `ReporteController` con los 4 endpoints GET (`/clientes-frecuentes`, `/modelos-mas-vendidos`, `/pendientes-impresion`, `/saldos-pendientes`), validación de rango de fechas (`fechaDesde <= fechaHasta`) y exclusión de inactivos/cancelados; verificar con tests JUnit en `ReporteServiceTest` y `@WebMvcTest` en `ReporteControllerTest`.

## 2. Tipos y Cliente API Frontend (`features/reportes/`, TDD)

- [x] 2.1 Crear `elsistema/frontend/src/features/reportes/types.ts` y `reportesApi.ts` (`obtenerClientesFrecuentes`, `obtenerModelosMasVendidos`, `obtenerPendientesImpresion`, `obtenerSaldosPendientes`); verificar query params y propagación de `ApiError` en `reportesApi.test.ts`.

## 3. Tablero de Reportes React (`features/reportes/`, TDD)

- [x] 3.1 Implementar `ReportesView.tsx` y `ReportesView.css` siguiendo el mockup aprobado (`mockups/reportes.html`): tarjetas KPI, 4 pestañas de reporte, presets y rango `Desde`/`Hasta` con validación inline, barras proporcionales de ranking, indicadores de atraso/`A cotizar`/`Excepción aplicada`, y estados de carga, vacío y reintento; verificar con `ReportesView.test.tsx`.

## 4. Integración en `AppShell` (TDD)

- [x] 4.1 Conectar `<ReportesView />` en la pestaña `Reportes` de `elsistema/frontend/src/shared/layout/AppShell.tsx` y actualizar `AppShell.test.tsx` verificando el render del módulo al cambiar de pestaña.

## 5. Verificación integral de `C-09`

- [x] 5.1 Ejecutar `.\gradlew.bat test --no-daemon` en `elsistema/backend/`, `npm test -- --run` y `npm run build` en `elsistema/frontend/`, confirmar `0` usos de `any`, `0` emojis y textos sin jerga interna, y validar `openspec validate reportes-operativos-y-comerciales --strict`.
