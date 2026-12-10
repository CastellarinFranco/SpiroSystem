# Design — `pedidos-y-productos-backend` (`C-04`)

## Context

`C-01`, `C-02` (`clientes`) y `C-03` (`modelos`) ya están implementados y archivados en `elsistema/backend/` (Java 25, Spring Boot 4.2.0, Flyway + `hibernate.ddl-auto=validate`). Las tablas `pedidos` y `pedido_productos` ya existen en `V1__init_schema.sql` con todos sus `CHECK` base y FKs `ON DELETE RESTRICT`, mientras que las reglas flexibles (`RN-PE-03`, `RN-PE-04`, `RN-PE-05`) se evalúan en servicio usando `BusinessRuleException` (HTTP `422` + `requiresExceptionConfirmation: true`). Ver `proposal.md` para la motivación.

- **Política de diseño visual**: `Decision: no (no UI)` — este change es exclusivamente backend REST; la interfaz de pedidos pertenece a `C-08`.
- **Gobernanza**: **CRÍTICO** (contiene las reglas comerciales y financieras centrales de SpiroSystem).

## Goals / Non-Goals

**Goals:**
- Modelar `Pedido`, `PedidoProducto` y los enums `EstadoPedido`, `EstadoProducto`, `MedioPago` con paridad exacta respecto a `V1__init_schema.sql` (`ddl-auto=validate`).
- Implementar de forma auditable, determinística y testeable las reglas `RN-PE-01..05`, `RN-PE-07..08` y `RN-GL-01`.
- Proveer filtros operativos rápidos en `GET /api/v1/pedidos` listos para el tablero de `C-08`.
- Preparar la estructura de `Pedido` para que `C-05` (`pagos-pedido-backend`) y `C-06` (`trabajos-impresion-y-bitacora-backend`) puedan acoplarse en paralelo en Gate 3 sin refactorizaciones disruptivas.

**Non-Goals:**
- No crear la entidad `PagoPedido` ni endpoints `/pagos` (corresponde a `C-05`).
- No crear `TrabajoImpresion` (corresponde a `C-06`).
- No modificar migraciones Flyway `V1` / `V2`.

## Decisions

### 1. Enums y Entidades JPA
- `enums/EstadoPedido.java`: `SOLICITADO`, `PENDIENTE_IMPRESION`, `REALIZADO`, `ENTREGADO`, `CANCELADO`.
- `enums/EstadoProducto.java`: `SOLICITADO`, `PENDIENTE_IMPRESION`, `IMPRIMIENDO`, `REALIZADO`, `CANCELADO`.
- `enums/MedioPago.java`: `EFECTIVO`, `TRANSFERENCIA`, `MIXTO`.
- `entities/Pedido.java` (extiende `BaseEntity`, `@Table(name = "pedidos")`):
  - `cliente` (`@ManyToOne(fetch = FetchType.LAZY)`, `cliente_id` NOT NULL).
  - `productos` (`@OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL)` — **sin** `orphanRemoval = true`, para garantizar cero `DELETE` físicos en PostgreSQL).
  - Fechas `LocalDate`: `fechaSolicitado`, `fechaSenado`, `fechaEstimada`, `fechaSaldado`, `fechaEntregado`.
  - Montos `BigDecimal` (`precision = 12, scale = 2`): `montoSena` (default `0.00`), `montoPagado` (default `0.00`), `montoTotal` (nullable).
  - Flags booleanos: `excepcionSena`, `excepcionPlazo`, `excepcionEntrega` + `notasExcepcion`, `notas`.
- `entities/PedidoProducto.java` (extiende `BaseEntity`, `@Table(name = "pedido_productos")`):
  - `pedido` (`@ManyToOne(fetch = FetchType.LAZY)`, `pedido_id` NOT NULL).
  - `modelo` (`@ManyToOne(fetch = FetchType.LAZY)`, `modelo_id` nullable).
  - `descripcionProducto` (`VARCHAR(200)` NOT NULL), `cantidad` (`INTEGER` NOT NULL, `>= 1`), `precioUnitario` (`NUMERIC(12,2)` nullable), `rutaArchivoAjustado` (`VARCHAR(500)` nullable), `estadoProducto` (`EstadoProducto`, default `SOLICITADO`).

### 2. Cálculo de totales, correlatividad y manejo de ítems en edición (`RN-PE-01`, `RN-PE-07`)
- **`numeroPedido`**: si viene `null` en `POST`, se calcula `COALESCE(MAX(numero_pedido), 0) + 1` vía `PedidoRepository.findMaxNumeroPedido()`. Si viene informado y ya existe, se lanza `ConflictException` (`409`).
- **`montoTotal`**:
  - Si el request incluye `montoTotal != null`, se usa ese valor manual.
  - Si `montoTotal == null`, se suman `cantidad * precioUnitario` solo si todos los productos activos no cancelados tienen `precioUnitario != null`; si falta algún precio, `montoTotal` queda `null` (`Pendiente de cotizar`).
- **Sincronización inicial de montos en `C-04`**: si en `POST`/`PUT` se informa `montoSena > 0` y no se informa un `montoPagado` mayor, `montoPagado` toma al menos `montoSena` (en `C-05`, `PagoService` recalculará ambos desde `pagos_pedido`). Si `montoTotal != null && montoPagado >= montoTotal` y `fechaSaldado == null`, se setea `fechaSaldado = LocalDate.now()`.
- **Edición de ítems en `PUT /api/v1/pedidos/{id}`**: los ítems existentes con `id` presente en el request se actualizan; los ítems nuevos (`id == null`) se agregan; los ítems activos previos que no figuren en el request se dan de baja lógica (`markDeleted()` + `estadoProducto = CANCELADO`), nunca `DELETE` físico.

### 3. Reglas comerciales flexibles (`RN-PE-02`, `RN-PE-03`, `RN-PE-04`, `RN-PE-05`)
Evaluadas en `PedidoService` con `BusinessRuleException` (HTTP `422` con `requiresExceptionConfirmation: true`):
1. **Fecha estimada (`RN-PE-02`)**: cuando el pedido pasa a `PENDIENTE_IMPRESION` (o tiene `fechaSenado != null`) y `fechaEstimada == null`, se asigna `fechaBase.plusDays(14)` donde `fechaBase = fechaSenado != null ? fechaSenado : fechaSolicitado`.
2. **Seña ≥ 50% (`RN-PE-03`)**: al crear o actualizar un pedido con destino `PENDIENTE_IMPRESION` o `REALIZADO`:
   - Requiere `montoTotal != null` y `montoPagado.compareTo(montoTotal.multiply(new BigDecimal("0.50"))) >= 0` (si `montoTotal == 0`, se considera cumplido).
   - Si no cumple y `!excepcionSena`, lanza `BusinessRuleException("RN-PE-03", "excepcionSena", ...)`.
3. **Ventana 7–30 días (`RN-PE-04`)**: cuando `fechaEstimada != null`, se calcula `dias = ChronoUnit.DAYS.between(fechaBase, fechaEstimada)` (usando `fechaSenado != null ? fechaSenado : fechaSolicitado`).
   - Si `dias < 7 || dias > 30` y `!excepcionPlazo`, lanza `BusinessRuleException("RN-PE-04", "excepcionPlazo", ...)`.
4. **Entrega saldada (`RN-PE-05`)**: en `PATCH /api/v1/pedidos/{id}/entregar` (o `PUT` con destino `ENTREGADO`):
   - Si el pedido está `CANCELADO`, lanza `BadRequestException` (`400`).
   - Si `montoTotal == null || montoPagado.compareTo(montoTotal) < 0` y `!excepcionEntrega`, lanza `BusinessRuleException("RN-PE-05", "excepcionEntrega", ...)`.
   - Al confirmarse, establece `estado = ENTREGADO` y `fechaEntregado = request.fechaEntregado() != null ? request.fechaEntregado() : LocalDate.now()`.

### 4. Avance independiente por producto (`RN-PE-08`) y `BadRequestException`
- `PATCH /api/v1/pedidos/{pedidoId}/productos/{productoId}/estado`: actualiza `estadoProducto` de un ítem activo perteneciente al pedido activo. Si el pedido está `CANCELADO` o `ENTREGADO`, rechaza con `400 Bad Request` (`BadRequestException`).
- Tras cambiar el estado del producto, si el pedido está en `SOLICITADO` o `PENDIENTE_IMPRESION` y todos los productos activos con `estadoProducto != CANCELADO` (al menos uno) están en `REALIZADO`, el pedido pasa automáticamente a `REALIZADO`.
- Se agrega `exceptions/BadRequestException.java` y su handler en `GlobalExceptionHandler` devolviendo HTTP `400` con código `"BAD_REQUEST"`.

### 5. Contrato REST `/api/v1/pedidos`

| Método | Ruta | Parámetros / Body | Éxito | Errores |
|---|---|---|---|---|
| `GET` | `/api/v1/pedidos` | `?estado=`, `?clienteId=`, `?q=`, `?filtro=` | `200 OK` `List<PedidoResumenResponse>` | `400` |
| `GET` | `/api/v1/pedidos/{id}` | — | `200 OK` `PedidoResponse` (con `productos` activos) | `404` |
| `POST` | `/api/v1/pedidos` | `PedidoRequest` (`@Valid`) | `201 Created` `PedidoResponse` | `400`, `404`, `409`, `422` |
| `PUT` | `/api/v1/pedidos/{id}` | `PedidoRequest` (`@Valid`) | `200 OK` `PedidoResponse` | `400`, `404`, `409`, `422` |
| `PATCH` | `/api/v1/pedidos/{id}/productos/{productoId}/estado` | `ActualizarEstadoProductoRequest` (`@Valid`) | `200 OK` `PedidoResponse` | `400`, `404` |
| `PATCH` | `/api/v1/pedidos/{id}/entregar` | `EntregarPedidoRequest` (opcional) | `200 OK` `PedidoResponse` | `400`, `404`, `422` |
| `PATCH` | `/api/v1/pedidos/{id}/cancelar` | — | `200 OK` `PedidoResponse` | `400`, `404` |
| `DELETE` | `/api/v1/pedidos/{id}` | — | `204 No Content` | `404` |

Valores de `?filtro=`:
- `EN_CONSULTA`: `estado = SOLICITADO`
- `POR_IMPRIMIR`: `estado = PENDIENTE_IMPRESION`
- `SALDO_PENDIENTE`: `estado NOT IN (CANCELADO)` y (`montoTotal IS NULL` o `montoPagado < montoTotal`)
- `ENTREGAS_SEMANA`: `estado NOT IN (ENTREGADO, CANCELADO)` y `fechaEstimada BETWEEN hoy AND hoy + 7 días`
- `ATRASADOS`: `estado NOT IN (ENTREGADO, CANCELADO)` y `fechaEstimada < hoy`

## Risks / Trade-offs

- **[Cálculo de `montoPagado` antes de `C-05`]** → En `C-04` el pedido acepta `montoSena` / `montoPagado` directamente para poder operar y testear `RN-PE-03`/`RN-PE-05`; cuando `C-05` incorpore `pagos_pedido`, `PagoService` pasará a ser la fuente de verdad transaccional que actualiza esos campos en `Pedido`.
- **[Evaluación de múltiples reglas 422 a la vez]** → Se valida en orden determinístico (`RN-PE-03` seña → `RN-PE-04` plazo → `RN-PE-05` entrega), devolviendo la primera excepción no confirmada con su `confirmationField` exacto para que el operador confirme cada excepción de forma explícita.
