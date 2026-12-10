# Proposal — `pedidos-y-productos-backend` (`C-04`)

## Why

Spiro necesita gestionar el ciclo completo de pedidos multi-producto —desde la consulta inicial sin precio cerrado hasta la producción y entrega— reemplazando las fórmulas manuales y notas dispersas de Google Sheets (`US-006`, `US-007`, `RN-PE-01..08`). Con `C-02` (Clientes) y `C-03` (Modelos) archivados, Gate 2 habilita este núcleo comercial de gobernanza **CRÍTICA** que implementa las reglas flexibles con advertencia HTTP `422` y confirmación manual explícita (`excepcion_sena`, `excepcion_plazo`, `excepcion_entrega`).

## What Changes

- Se crean los enums de dominio `EstadoPedido`, `EstadoProducto` y `MedioPago` alineados con los `CHECK` de `V1__init_schema.sql`.
- Se implementan las entidades JPA `Pedido` y `PedidoProducto` (extendiendo `BaseEntity`) junto con `PedidoRepository` y `PedidoProductoRepository` con consultas filtradas por `activo = TRUE` y filtros operativos rápidos (`EN_CONSULTA`, `POR_IMPRIMIR`, `SALDO_PENDIENTE`, `ENTREGAS_SEMANA`, `ATRASADOS`).
- Se implementa `PedidoService` con las reglas `RN-PE-01..05`, `RN-PE-07..08` y `RN-GL-01`:
  - Alta y edición de pedidos multi-producto con soporte para consulta sin precio (`SOLICITADO` con `montoTotal` y `precioUnitario` en `null`) y cálculo automático de `montoTotal` (editable manualmente).
  - Correlatividad automática de `numeroPedido` (`MAX + 1` si no se envía, o rechazo `409 Conflict` si está duplicado).
  - Cálculo automático editable de `fechaEstimada = fechaBase + 14 días` (`RN-PE-02`).
  - Validaciones flexibles con advertencia HTTP `422` (`BusinessRuleException` + `requiresExceptionConfirmation: true`) salvo confirmación explícita: seña ≥ 50% (`RN-PE-03` / `excepcionSena`), ventana 7–30 días (`RN-PE-04` / `excepcionPlazo`) y entrega saldada (`RN-PE-05` / `excepcionEntrega`).
  - Avance independiente por producto y promoción automática del pedido a `REALIZADO` cuando todos sus productos activos no cancelados están en `REALIZADO` (`RN-PE-08`).
  - Cancelación operativa (`estado = CANCELADO`) y baja lógica universal (`activo = FALSE`, `deleted_at`) sin `DELETE` físico.
- Se agrega manejo uniforme de errores `400 Bad Request` para transiciones inválidas (`BadRequestException` en `GlobalExceptionHandler`).
- Se exponen DTOs de entrada/salida y `PedidoController` bajo `/api/v1/pedidos`, acompañados de suite TDD completa bajo `elsistema/backend/`.
- **Fuera de alcance**: tabla/API de pagos detallados `pagos_pedido` y recálculo transaccional desde múltiples pagos (`C-05`), trabajos de impresión y bitácora (`C-06`), UI React (`C-08`) e importador CSV histórico (`C-10`).

## Capabilities

### New Capabilities
- `pedidos-api`: gestión REST de pedidos multi-producto, consulta sin precio, fecha estimada `+14 días`, reglas comerciales flexibles con excepción HTTP `422`, avance independiente por producto, filtros rápidos, entrega, cancelación y baja lógica (`RN-PE-01..05`, `RN-PE-07..08`, `RN-GL-01`).

### Modified Capabilities

## Impact

- **Código afectado**: nuevos archivos en `elsistema/backend/src/main/java/com/spirosystem/{enums,entities,repository,dto,services,controllers,exceptions}/`, actualización puntual de `GlobalExceptionHandler` para `BadRequestException` y tests bajo `elsistema/backend/src/test/java/com/spirosystem/`.
- **Base de datos**: sin cambios de esquema ni nuevas migraciones Flyway; reutiliza las tablas `pedidos` y `pedido_productos` creadas en `C-01` manteniendo `hibernate.ddl-auto=validate`.
- **Desbloqueos**: habilita Gate 3 en paralelo (`C-05 pagos-pedido-backend` y `C-06 trabajos-impresion-y-bitacora-backend`).
