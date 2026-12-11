# Design — `pagos-pedido-backend` (`C-05`)

## Context

`C-04` dejó operativo el agregado `Pedido` / `PedidoProducto` en `elsistema/backend/`, y `V1__init_schema.sql` + `V2__partial_unique_indexes.sql` ya definen la tabla `pagos_pedido` (`id`, `pedido_id`, `tipo`, `monto`, `medio_pago`, `fecha_pago`, `observacion`, auditoría `BaseEntity`) con `CHECK (tipo IN ('SENA', 'PARCIAL', 'SALDO', 'TOTAL'))`, `CHECK (monto > 0)`, `CHECK (medio_pago IN ('EFECTIVO', 'TRANSFERENCIA'))` e índice parcial `idx_pagos_pedido_fk_activo`. Ver `proposal.md` para la motivación.

- **Política de diseño visual**: `Decision: no (no UI)` — cambio exclusivamente backend REST; la UI de pagos entra en `C-08`.
- **Gobernanza**: **CRÍTICO** (impacto directo sobre saldos, señas y consistencia financiera de `pedidos`).

## Goals / Non-Goals

**Goals:**
- Implementar `TipoPago`, `PagoPedido`, `PagoPedidoRepository`, `PagoService`, DTOs y `PagoController` siguiendo la arquitectura TP6 y manteniendo `hibernate.ddl-auto=validate`.
- Integrar `PedidoService` con `PagoPedidoRepository` para persistir pagos iniciales en `pagos_pedido` al crear pedidos con seña/pago, preservar los totales derivados en `PUT /api/v1/pedidos/{id}` (recalculando/limpiando `fechaSaldado` según el nuevo `montoTotal`) y propagar la baja lógica a `pagos_pedido` en `DELETE /api/v1/pedidos/{id}`.
- Preservar baja lógica universal (`RN-GL-01`) sin `DELETE` físicos en PostgreSQL.

**Non-Goals:**
- No agregar nuevas migraciones Flyway (`pagos_pedido` ya existe en `V1`).
- No implementar trabajos de impresión (`C-06`) ni reportes (`C-09`).
- No integrar pasarelas externas de cobro.

## Decisions

### 1. Entidad `PagoPedido` y Enum `TipoPago`
- `enums/TipoPago.java`: `SENA`, `PARCIAL`, `SALDO`, `TOTAL`.
- `entities/PagoPedido.java` (extiende `BaseEntity`, `@Table(name = "pagos_pedido")`):
  - `id` (`IDENTITY`), `pedido` (`@ManyToOne(fetch = FetchType.LAZY, optional = false)`, `pedido_id` NOT NULL).
  - `tipo` (`@Enumerated(EnumType.STRING)`, `VARCHAR(20)` NOT NULL).
  - `monto` (`BigDecimal`, `precision = 12, scale = 2`, NOT NULL).
  - `medioPago` (`@Enumerated(EnumType.STRING)` usando `MedioPago`, `VARCHAR(20)` NOT NULL — restringido en servicio a `EFECTIVO` o `TRANSFERENCIA` para respetar `chk_pagos_medio_pago`).
  - `fechaPago` (`LocalDate`, NOT NULL, default `LocalDate.now()`).
  - `observacion` (`VARCHAR(255)`, nullable).

### 2. Recálculo determinístico y transaccional en `PagoService` (`RN-PE-06`)
En un método privado `recalcularTotalesPedido(Pedido pedido)` ejecutado dentro de la misma transacción tras cada `registrar` o `anular`:
1. Consultar `List<PagoPedido> pagosActivos = pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(pedido.getId())`.
2. `montoPagado = SUM(p.getMonto())` (o `BigDecimal.ZERO` si está vacía).
3. `montoSena = SUM(p.getMonto())` filtrando `p.getTipo() == TipoPago.SENA` (o `BigDecimal.ZERO`).
4. `fechaSenado`: primera `fechaPago` entre los pagos activos de tipo `SENA`, o `null` si no quedan pagos activos de tipo `SENA`. Si `fechaSenado != null && pedido.getFechaEstimada() == null`, establecer `fechaEstimada = fechaSenado.plusDays(14)` (`RN-PE-02`).
5. `medioPago` consolidado del pedido:
   - Sin pagos activos → `null`
   - 1 único medio distinto entre los pagos activos → ese medio (`EFECTIVO` o `TRANSFERENCIA`)
   - Más de 1 medio distinto → `MedioPago.MIXTO`
6. `fechaSaldado`:
   - Si `pedido.getMontoTotal() != null && montoPagado.compareTo(pedido.getMontoTotal()) >= 0` → máxima `fechaPago` de `pagosActivos` (o `LocalDate.now()` si `montoTotal == 0`).
   - En caso contrario → `null` (revierte el estado de saldado si una anulación deja saldo pendiente).
7. Guardar `pedidoRepository.save(pedido)`.

### 3. Validaciones de negocio
- Pedido padre debe existir y estar activo (`findByIdAndActivoTrue` → `404` si no).
- Al registrar (`POST`): rechazar con `BadRequestException` (`400`) si `pedido.getEstado() == EstadoPedido.CANCELADO` o si `request.medioPago() == MedioPago.MIXTO`.
- `observacion` normalizada con `trimToNull`.
- Al anular (`DELETE`): buscar vía `findByIdAndPedidoIdAndActivoTrue(pagoId, pedidoId)` (`404` si no existe, está inactivo o pertenece a otro pedido), llamar `pago.markDeleted()`, persistir y recalcular el pedido padre.

### 4. Contrato REST `/api/v1/pedidos/{pedidoId}/pagos`

| Método | Ruta | Body | Éxito | Errores |
|---|---|---|---|---|
| `GET` | `/api/v1/pedidos/{pedidoId}/pagos` | — | `200 OK` `List<PagoPedidoResponse>` | `404` |
| `POST` | `/api/v1/pedidos/{pedidoId}/pagos` | `PagoPedidoRequest` (`@Valid`) | `201 Created` `PagoPedidoResponse` | `400`, `404` |
| `DELETE` | `/api/v1/pedidos/{pedidoId}/pagos/{pagoId}` | — | `204 No Content` | `404` |

`PagoPedidoResponse` incluye los datos del pago (`id`, `pedidoId`, `tipo`, `monto`, `medioPago`, `fechaPago`, `observacion`, `createdAt`) más un resumen instantáneo del pedido recalculado (`pedidoMontoPagado`, `pedidoSaldoPendiente`, `pedidoMedioPago`, `pedidoFechaSaldado`) para que la UI de `C-08` actualice el tablero sin refetch obligatorio.

### 5. Integración transaccional con `PedidoService` (`C-04` ↔ `C-05`)
- **`POST /api/v1/pedidos` con seña o pago inicial**: cuando `montoPagado > 0` (o `montoSena > 0`), `PedidoService.crear()` exige `medioPago` individual (`EFECTIVO` o `TRANSFERENCIA`, nunca `MIXTO`) y persiste las filas correspondientes en `pagos_pedido` (`TipoPago.SENA` y, si `montoPagado > montoSena`, un segundo pago `SALDO`/`PARCIAL`; o `TOTAL`/`PARCIAL` si `montoSena == 0`).
- **`PUT /api/v1/pedidos/{id}`**: no sobrescribe `montoSena`, `montoPagado`, `fechaSenado` ni `medioPago` (fuente de verdad exclusiva en `pagos_pedido` / `PagoService`) y recalcula o limpia `fechaSaldado` cuando cambia `montoTotal`.
- **`DELETE /api/v1/pedidos/{id}`**: propaga la baja lógica (`activo = FALSE`, `deleted_at`) a todos los `PagoPedido` activos asociados al pedido.

## Risks / Trade-offs

- **[Consistencia C-04 ↔ C-05]** → Todos los cobros iniciales ingresados desde `POST /api/v1/pedidos` quedan respaldados por filas reales en `pagos_pedido`, y `PUT /api/v1/pedidos/{id}` protege los campos financieros derivados para evitar pérdidas silenciosas al recalcular desde `PagoService`.
- **[Sobrepago accidental]** → Se permite registrar pagos que superen ligeramente `montoTotal` (ej. propina o ajuste previo a corregir `montoTotal`) sin romper la operación, marcando `saldoPendiente = 0.00` y `fechaSaldado` poblada.
