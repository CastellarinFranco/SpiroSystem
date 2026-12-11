# Proposal — `trabajos-impresion-y-bitacora-backend` (`C-06`)

## Why

El operador necesita gestionar la cola operativa de impresiones vinculadas a cada producto de pedido y consultar una bitácora técnica consolidada por modelo para repetir configuraciones exitosas y evitar errores previos al laminar (`RN-TI-01..03`, `RN-MO-02`). Con `C-04` (`pedidos-y-productos-backend`) ya archivado y la tabla `trabajos_impresion` creada en Neon desde `V1__init_schema.sql`, este cambio completa la Fase 3 de backend y desbloquea las pantallas operativas y reportes de las Fases 4 y 5.

## What Changes

- Incorporar la capa de dominio y persistencia para trabajos de impresión (`TrabajoImpresion`, `EstadoTrabajo` con valores `PENDIENTE`, `IMPRIMIENDO` e `IMPRESO` sin `FALLIDO`, `ResultadoBitacora` con valores `BIEN`, `CON_DETALLES` y `PROBLEMA_DETECTADO`, y `TrabajoImpresionRepository`).
- Implementar `TrabajoImpresionService` con validaciones de trazabilidad a `pedido_productos` activos, campos técnicos opcionales (`tipo_filamento`, `cantidad_filamento_g`, `horas_impresion`, `notas_tecnicas`, `url_foto_resultado`), sincronización automática con el estado del `PedidoProducto` y auto-promoción del `Pedido` a `REALIZADO` respetando `RN-PE-03` y baja lógica universal (`RN-GL-01`).
- Exponer la API REST de cola y transiciones de impresión bajo `/api/v1/trabajos-impresion` (`GET`, `GET /{id}`, `POST`, `PATCH /{id}`, `DELETE /{id}` lógico).
- Exponer el endpoint de bitácora técnica consolidada por modelo `GET /api/v1/modelos/{id}/bitacora` en `ModeloController` (con filtro opcional por `resultado`).

## Capabilities

### New Capabilities
- `trabajos-impresion-api`: Cola operativa y ciclo de vida de trabajos de impresión ligados a productos de pedidos (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO` sin estado `FALLIDO`), sincronización de avance con `pedido_productos`/`pedidos`, baja lógica y consulta cronológica inversa de bitácora técnica por modelo.

### Modified Capabilities
<!-- No se modifican requerimientos de capabilities existentes (modelos-api conserva su CRUD y baja lógica intactos). -->

## Impact

- **Backend (`elsistema/backend/`)**: nuevas clases en `enums/`, `entities/`, `repository/`, `dto/`, `services/` y `controllers/` (`TrabajoImpresionController`), más inyección de `TrabajoImpresionService` en `ModeloController` para `GET /api/v1/modelos/{id}/bitacora`.
- **Base de datos**: reutiliza la tabla `trabajos_impresion` e índice `idx_trabajos_estado_activo` ya definidos en `V1__init_schema.sql` y `V2__partial_unique_indexes.sql`, manteniendo `hibernate.ddl-auto=validate` sin nuevas migraciones Flyway.
- **Dependencias**: desbloquea `C-07` (`clientes-y-modelos-frontend`), `C-08` (`pedidos-pagos-y-trabajos-frontend`) y `C-09` (`reportes-operativos-y-comerciales`).
