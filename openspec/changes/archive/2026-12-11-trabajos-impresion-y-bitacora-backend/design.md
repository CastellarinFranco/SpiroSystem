# Design — `trabajos-impresion-y-bitacora-backend` (`C-06`)

## Context

`C-04` dejó operativos `Pedido`, `PedidoProducto` y sus reglas de promoción (`RN-PE-03`, `RN-PE-08`), y `V1__init_schema.sql` + `V2__partial_unique_indexes.sql` ya crean la tabla `trabajos_impresion` e índice `idx_trabajos_estado_activo`. Ver `proposal.md` para la motivación y `specs/trabajos-impresion-api/spec.md` para los contratos observables.

- **Política de diseño visual**: `Decision: no (no UI)` — cambio exclusivamente backend REST; la UI de trabajos y bitácora entra en `C-07` y `C-08`.
- **Gobernanza**: **MEDIO** (lógica operativa de producción y sincronización de estados sobre `pedido_productos` / `pedidos`).

## Goals / Non-Goals

**Goals:**
- Implementar `EstadoTrabajo`, `ResultadoBitacora`, `TrabajoImpresion`, `TrabajoImpresionRepository`, DTOs, `TrabajoImpresionService` y `TrabajoImpresionController` con `hibernate.ddl-auto=validate`.
- Agregar `GET /api/v1/modelos/{id}/bitacora` en `ModeloController` delegando en `TrabajoImpresionService`.
- Sincronizar estados de trabajo, `PedidoProducto` y `Pedido` sin estado `FALLIDO` (`RN-TI-02`) y respetar `RN-PE-03` si un pedido `SOLICITADO` llega a `REALIZADO`.
- Evitar N+1 en consultas de cola y bitácora mediante `JOIN FETCH`.

**Non-Goals:**
- No agregar nuevas migraciones Flyway (`trabajos_impresion` ya existe en `V1`).
- No modelar impresoras ni colas por máquina (`DD-07`).
- No almacenar archivos binarios ni fotos en servidor/BD (`RN-GL-03`; `url_foto_resultado` es solo URL http/https).

## Decisions

### 1. Enums y Entidad `TrabajoImpresion` alineados a `V1__init_schema.sql`
- `enums/EstadoTrabajo.java`: `PENDIENTE`, `IMPRIMIENDO`, `IMPRESO` (sin `FALLIDO`, cumpliendo `chk_trabajos_estado`).
- `enums/ResultadoBitacora.java`: `BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO` (cumpliendo `chk_trabajos_resultado`).
- `entities/TrabajoImpresion.java` (extiende `BaseEntity`, `@Table(name = "trabajos_impresion")`):
  - `id` (`IDENTITY`), `pedidoProducto` (`@ManyToOne(fetch = FetchType.LAZY, optional = false)`, `pedido_producto_id` NOT NULL).
  - `estado` (`@Enumerated(EnumType.STRING)`, `VARCHAR(20)` NOT NULL, default `EstadoTrabajo.PENDIENTE`).
  - `tipoFilamento` (`VARCHAR(80)`), `cantidadFilamentoG` (`NUMERIC(10, 2)`), `horasImpresion` (`NUMERIC(6, 2)`).
  - `resultadoBitacora` (`@Enumerated(EnumType.STRING)`, `VARCHAR(24)`), `notasTecnicas` (`TEXT`), `urlFotoResultado` (`VARCHAR(500)`).
  - `fechaInicio` (`Instant`), `fechaFin` (`Instant`).

### 2. Validaciones de entrada y DTOs
- `TrabajoImpresionRequest` (`POST`) y `ActualizarTrabajoImpresionRequest` (`PATCH`):
  - `tipoFilamento`: `@Size(max = 80)`
  - `cantidadFilamentoG`: `@DecimalMin("0.01")`, `@Digits(integer = 8, fraction = 2)` (ajusta exacto a `NUMERIC(10,2)`).
  - `horasImpresion`: `@DecimalMin("0.01")`, `@Digits(integer = 4, fraction = 2)` (ajusta exacto a `NUMERIC(6,2)`).
  - `urlFotoResultado`: `@Size(max = 500)` + `@AssertTrue` validando esquema `http://` o `https://` cuando no está en blanco (mismo helper/patrón que `ModeloRequest`).
  - En `PATCH`, todos los campos son opcionales; los strings no nulos se normalizan con `trimToNull` cuando vienen provistos (preservando valores existentes si el campo se omite en `null`).
- `TrabajoImpresionResponse` y `BitacoraModeloEntryResponse`: devuelven datos del trabajo junto con contexto resumido (`pedidoProductoId`, `descripcionProducto`, `pedidoId`, `numeroPedido`, `fechaEstimada`, `modeloId`, `modeloNombre`, `clienteDisplay`) resuelto sin N+1 vía `JOIN FETCH`.

### 3. Reglas de transición y sincronización en `TrabajoImpresionService`
- **Creación (`POST /api/v1/trabajos-impresion`)**:
  - Buscar `PedidoProducto` activo cuyo `pedido` también esté activo (`404` si no existe o está inactivo).
  - Rechazar con `400 BadRequestException` si `producto.estadoProducto == CANCELADO` o si `pedido.estado` es `CANCELADO` o `ENTREGADO`.
  - Estado inicial por defecto: `PENDIENTE` (si `request.estado()` es `null`). Si nace en `IMPRIMIENDO`, poblar `fechaInicio = Instant.now()` (o el enviado) y pasar `producto` a `EstadoProducto.IMPRIMIENDO`; si nace en `PENDIENTE` y el producto estaba en `SOLICITADO`, pasarlo a `PENDIENTE_IMPRESION`; si nace en `IMPRESO`, fijar `fechaInicio` + `fechaFin` y promover producto/pedido.
- **Actualización (`PATCH /api/v1/trabajos-impresion/{id}`)**:
  - Rechazar con `400` si `pedido.estado` es `CANCELADO` o `ENTREGADO`, o si `producto.estadoProducto == CANCELADO`.
  - Si el nuevo estado es `IMPRIMIENDO`: setear `fechaInicio` si estaba en `null`, limpiar `fechaFin`, pasar `producto` a `EstadoProducto.IMPRIMIENDO`.
  - Si el nuevo estado es `PENDIENTE` (incluye reporte de problema `RN-TI-02`): limpiar `fechaFin`, pasar `producto` a `EstadoProducto.PENDIENTE_IMPRESION`, conservar `resultadoBitacora` (por ejemplo `PROBLEMA_DETECTADO`) y `notasTecnicas`.
  - Si el nuevo estado es `IMPRESO`: setear `fechaInicio` si faltaba, fijar `fechaFin = Instant.now()` (si no se envió), pasar `producto` a `EstadoProducto.REALIZADO`. Si todos los `PedidoProducto` activos no cancelados del pedido están en `REALIZADO`, promover el pedido a `REALIZADO`: si estaba en `SOLICITADO`, validar primero `RN-PE-03` (seña ≥ 50% o `excepcionSena = true`, lanzando `422 BusinessRuleException` si falta).
- **Baja lógica (`DELETE /api/v1/trabajos-impresion/{id}`)**:
  - `findByIdAndActivoTrueAndPedidoActivoTrue` (`404` si no existe), llamar `trabajo.markDeleted()`, guardar sin `DELETE` físico. Si el producto estaba en `IMPRIMIENDO` y no le quedan otros trabajos activos `IMPRIMIENDO`, revertir el producto a `PENDIENTE_IMPRESION` para no dejarlo colgado en pantalla.

### 4. Consultas de Cola y Bitácora por Modelo
- **Cola operativa (`GET /api/v1/trabajos-impresion`)**:
  - Parámetros opcionales: `estado` (`EstadoTrabajo`), `pedidoId` (`Long`), `modeloId` (`Long`).
  - Consulta JPA con `JOIN FETCH` sobre `pedidoProducto`, `pedido`, `cliente` y `LEFT JOIN FETCH` sobre `modelo`, filtrando `t.activo = true AND pp.activo = true AND p.activo = true`, ordenada por `p.fechaEstimada ASC NULLS LAST, t.createdAt ASC, t.id ASC`.
- **Bitácora por modelo (`GET /api/v1/modelos/{id}/bitacora`)**:
  - Implementada en `ModeloController` inyectando `TrabajoImpresionService` (mantiene un único controller por prefijo `/api/v1/modelos`; requiere actualizar `ModeloControllerTest` con `@MockitoBean TrabajoImpresionService`).
  - Valida que el `Modelo` exista y esté activo (`404` si no).
  - Lista trabajos activos vinculados a `pedido_productos` de ese `modeloId` (filtrable por `resultado`), ordenados por `COALESCE(t.fechaFin, t.fechaInicio, t.createdAt) DESC, t.id DESC`.

## Risks / Trade-offs

- **[Pedido aún en `SOLICITADO` cuando se imprime su último producto]** → Se reutiliza la misma guarda `RN-PE-03` (`422 BusinessRuleException`) que aplica `PedidoService.maybePromoteOrderToRealizado` para evitar saltarse la validación de seña mínima.
- **[Inyección adicional en `ModeloController`]** → Al sumar `TrabajoImpresionService` en `ModeloController`, `ModeloControllerTest` (`@WebMvcTest`) necesitará declarar `@MockitoBean private TrabajoImpresionService` además de los tests nuevos de `/bitacora`.
