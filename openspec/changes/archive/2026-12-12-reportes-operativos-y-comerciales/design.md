# Design — `reportes-operativos-y-comerciales` (`C-09`)

## Context

`C-01` a `C-08` completaron el esquema Flyway de 6 tablas, las APIs REST transaccionales y la SPA operativa (`Pedidos`, `Clientes`, `Modelos`, `Trabajos`). `C-09` agrega el módulo de reportes comerciales y operativos de solo lectura (ver motivación en [proposal.md](./proposal.md)).

## Design Stage (`system-and-mockups`)

- **Decision**: `yes` (requerido por política `Mode: system-and-mockups` en `design-system/README.md`).
- **Approval**: `approved` (aprobado por el usuario el 2026-12-12).
- **Mockup de referencia**: [mockups/reportes.html](./mockups/reportes.html)
- **Lineamientos visuales aplicados**:
  - Paleta oficial de `design-system/tokens.css` (`#4C182E` / `#F0BB31`, superficies cálidas, carbón `#22161B`) y badges oficiales: `Atrasado` / `Cancelado` en rojo (`--status-danger-*`), `Excepción aplicada` / `A cotizar` / `Solicitado` en amarillo translúcido (`--status-warn-*`), `Pendiente de impresión` / `Imprimiendo` en violeta (`--status-info-*`), `Realizado` / `Entregado` en verde (`--status-ok-*`).
  - Barras proporcionales CSS puras (`--brand-wine` / `--brand-gold`) para visualizar los rankings comerciales sin sumar dependencias externas de gráficos.
  - Lenguaje cotidiano claro sin jerga interna ni prefijos HTTP (`400`, `baja lógica`, `RF07`, `RF08`).

## Goals / Non-Goals

**Goals:**
- Exponer 4 endpoints GET de solo lectura bajo `/api/v1/reportes` usando DTOs Java `record` inmutables y `@Transactional(readOnly = true)` sin modificar el esquema de base de datos.
- Construir `elsistema/frontend/src/features/reportes/` en TypeScript estricto (`0` `any`, `0` emojis) reutilizando `apiRequest<T>`, `StatusBadge`, `formatMoney`, `formatDateShort` y `extractHumanErrorMessage`.
- Integrar `<ReportesView />` en la pestaña `Reportes` de `AppShell.tsx`.

**Non-Goals:**
- No exportar archivos CSV/Excel ni modificar migraciones Flyway (`V1`/`V2`).
- No implementar la migración histórica de Google Sheets (`C-10`).

## Decisions

### 1. Backend: Agregación en `ReporteService` sobre consultas JPA activas
- **Decisión**: Crear `ReporteController` (`/api/v1/reportes`) + `ReporteService` + 4 DTO records en `com.spirosystem.dto`:
  - `ClienteFrecuenteResponse(Long clienteId, String clienteDisplay, String whatsapp, String instagram, long cantidadPedidos, BigDecimal montoTotalFacturado, BigDecimal montoTotalPagado, LocalDate ultimoPedido)`
  - `ModeloMasVendidoResponse(Long modeloId, String nombre, String categoria, long unidadesVendidas, long cantidadPedidos, BigDecimal ingresosGenerados)`
  - `PendienteImpresionResponse(Long pedidoProductoId, Long pedidoId, Integer numeroPedido, Long clienteId, String clienteDisplay, Long modeloId, String modeloNombre, String descripcionProducto, Integer cantidad, EstadoProducto estadoProducto, LocalDate fechaEstimada, boolean atrasado)`
  - `SaldoPendienteResponse(Long pedidoId, Integer numeroPedido, Long clienteId, String clienteDisplay, EstadoPedido estado, LocalDate fechaSolicitado, LocalDate fechaEstimada, BigDecimal montoTotal, BigDecimal montoPagado, BigDecimal saldoPendiente, boolean aCotizar, boolean excepcionEntrega, String notasExcepcion)`
- **Alternativa considerada**: Queries SQL nativas por cada métrica vs. consultas JPQL sobre entidades activas (`PedidoRepository.findAllActivosOrderByFechaAndNumero()` y consultas de ítems con `JOIN FETCH`). Dado el volumen del taller (decenas a cientos de pedidos), agregar en Java sobre registros activos `WHERE activo = TRUE` evita SQL específico de dialecto (compatibilidad 100% H2 en tests y PostgreSQL en Neon) y reutiliza exactamente los criterios de `PedidoService`.
- **Validación de fechas**: Si `fechaDesde != null && fechaHasta != null && fechaDesde.isAfter(fechaHasta)`, lanzar `BadRequestException("La fecha desde no puede ser posterior a la fecha hasta")`. Si `limit != null && limit <= 0`, lanzar `BadRequestException`.

### 2. Frontend: Módulo `features/reportes/` sin librerías de gráficos externas
- `elsistema/frontend/src/features/reportes/types.ts`: interfaces `ClienteFrecuente`, `ModeloMasVendido`, `PendienteImpresionItem`, `SaldoPendientePedido`, `ReporteRangoFiltros`, `ReporteTabId`.
- `elsistema/frontend/src/features/reportes/reportesApi.ts`: `obtenerClientesFrecuentes(filters?, signal?)`, `obtenerModelosMasVendidos(filters?, signal?)`, `obtenerPendientesImpresion(signal?)`, `obtenerSaldosPendientes(signal?)`.
- `elsistema/frontend/src/features/reportes/ReportesView.tsx` + `ReportesView.css`:
  - Carga inicial en paralelo (`Promise.all`) para KPIs y vistas operativas/comerciales; al cambiar `Desde` / `Hasta` o un preset (`Últimos 30 días`, `Últimos 90 días`, `Este año`, `Todo el histórico`), valida `Desde <= Hasta` y recarga los dos rankings comerciales con el rango aplicado.
  - Navegación en 4 pestañas (`Clientes frecuentes`, `Modelos más vendidos`, `Pendientes de impresión`, `Saldos pendientes`) conservando la paleta oficial y estado vacío / error con botón `Reintentar`.

### 3. Integración en `AppShell.tsx`
- Conectar `<ReportesView />` cuando `activeModule === 'reportes'`, dejando únicamente el placeholder de `migracion` (`C-10`).

## Risks / Trade-offs

- **[Pedidos sin `montoTotal` (`A cotizar`) o ítems sin `precioUnitario` en rankings]** → En `clientes-frecuentes`, un pedido sin `montoTotal` cuenta en `cantidadPedidos` y aporta `0` en `montoTotalFacturado`; en `modelos-mas-vendidos`, un ítem sin `precioUnitario` suma `cantidad` en `unidadesVendidas` y `0` en `ingresosGenerados`, evitando `NullPointerException` y manteniendo conteos consistentes.
- **[Rendimiento futuro si la base crece mucho]** → Si en el futuro supera miles de pedidos, `ReporteService` puede delegar la agregación a consultas JPQL `GROUP BY` sin romper los contratos DTO ni la UI.
