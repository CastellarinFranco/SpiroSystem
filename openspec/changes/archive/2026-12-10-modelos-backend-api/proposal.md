# Proposal — `modelos-backend-api` (`C-03`)

## Why

Spiro necesita reemplazar su catálogo disperso entre tableros de Miro y carpetas locales por una biblioteca centralizada de modelos 3D (`US-004`, `RN-MO-01`, `RN-MO-03`, `RN-GL-01`, `RN-GL-03`) donde solo el nombre sea obligatorio y los enlaces externos (MakerWorld/Cults3D, Drive de publicidad), la ruta local y las notas técnicas sean opcionales. Con `C-01` y `C-02` archivados, completar `C-03` cierra Gate 1 y desbloquea Gate 2 (`C-04 pedidos-y-productos-backend`).

## What Changes

- Se implementa la entidad JPA `Modelo` mapeada a la tabla existente `modelos` (heredando baja lógica y auditoría de `BaseEntity`).
- Se implementa `ModeloRepository` con filtrado sobre modelos activos (`activo = TRUE`) por búsqueda textual (`q` sobre nombre, categoría y notas técnicas) y filtro por categoría (`categoria`).
- Se implementa `ModeloService` aplicando `RN-MO-01`, `RN-MO-03`, `RN-GL-01` y `RN-GL-03` (solo `nombre` obligatorio, normalización `trimToNull` en campos complementarios opcionales, validación de formato `http`/`https` en enlaces web opcionales, sin carga de binarios y baja lógica segura que conserva intactas las referencias históricas en `pedido_productos`).
- Se exponen DTOs de entrada/salida (`ModeloRequest`, `ModeloResponse`) y `ModeloController` bajo `/api/v1/modelos` (`GET`, `GET /{id}`, `POST`, `PUT /{id}`, `DELETE /{id}` lógico).
- Se agregan tests de repositorio, validación de DTOs, servicio y WebMvc siguiendo TDD estricto bajo `elsistema/backend/`.
- **Fuera de alcance**: endpoint de bitácora consolidada `GET /api/v1/modelos/{id}/bitacora` (`C-06`), interfaz React (`C-07`), entidades `Pedido` / `PedidoProducto` (`C-04`), subida de archivos binarios `.stl`/`.gcode` (`RN-GL-03`) y borrado físico en PostgreSQL.

## Capabilities

### New Capabilities
- `modelos-api`: CRUD REST, filtrado por nombre/categoría y baja lógica referencialmente segura para la biblioteca de modelos 3D (`RN-MO-01`, `RN-MO-03`, `RN-GL-01`, `RN-GL-03`).

### Modified Capabilities

## Impact

- **Código afectado**: nuevos archivos en `elsistema/backend/src/main/java/com/spirosystem/{entities,repository,dto,services,controllers}/` y tests en `elsistema/backend/src/test/java/com/spirosystem/`.
- **Base de datos**: sin cambios de esquema ni nuevas migraciones Flyway; reutiliza la tabla `modelos` y los índices `IDX_MODELOS_CATEGORIA` e `IDX_MODELOS_NOMBRE_ACTIVO` creados en `C-01`.
- **Desbloqueos**: junto con `C-02` ya archivado, completa Gate 1 y habilita `C-04` (`pedidos-y-productos-backend`) y posteriormente `C-06` y `C-07`.
