# Proposal — `clientes-backend-api` (`C-02`)

## Why

Spiro necesita centralizar su cartera de clientes en una API liviana sin exigir DNI ni correo electrónico (`US-002`, `US-003`), permitiendo alta rápida por nombre completo o apodo y medios de contacto opcionales (`whatsapp` texto plano e `instagram`) sin duplicados entre registros activos ni pérdida de historial al dar de baja. Tras archivar `C-01` (esquema Flyway, `BaseEntity`, `GlobalExceptionHandler` y conexión a Neon), Gate 1 habilita la implementación de este maestro core.

## What Changes

- Se implementa la entidad JPA `Cliente` mapeada a la tabla existente `clientes` (heredando baja lógica y auditoría de `BaseEntity`).
- Se implementa `ClienteRepository` con búsqueda sobre clientes activos (`activo = TRUE`) por nombre, apodo, WhatsApp o Instagram, validación de unicidad activa y consultas sobre la tabla `pedidos` para resumen acumulado y protección frente a pedidos activos en curso.
- Se implementa `ClienteService` aplicando las reglas `RN-CL-01..04` y `RN-GL-01` (identidad mínima flexible, normalización de contactos, unicidad activa con rechazo `409 Conflict` y baja lógica segura).
- Se exponen DTOs de entrada/salida (`ClienteRequest`, `ClienteResponse`, `ClienteResumenResponse`) y `ClienteController` bajo `/api/v1/clientes` (`GET`, `GET /{id}`, `POST`, `PUT /{id}`, `DELETE /{id}` lógico).
- Se agregan tests de repositorio, servicio y WebMvc siguiendo TDD estricto bajo `elsistema/backend/`.
- **Fuera de alcance**: interfaz React (`C-07`), entidades/endpoints de `modelos` (`C-03`) o `pedidos` (`C-04`), importación histórica CSV (`C-10`), campos DNI/correo y borrado físico en PostgreSQL.

## Capabilities

### New Capabilities
- `clientes-api`: CRUD REST, búsqueda, resumen histórico de pedidos y baja lógica protegida para clientes livianos sin DNI ni correo (`RN-CL-01..04`).

### Modified Capabilities

## Impact

- **Código afectado**: nuevos archivos en `elsistema/backend/src/main/java/com/spirosystem/{entities,repository,dto,services,controllers}/` y tests en `elsistema/backend/src/test/java/com/spirosystem/`.
- **Base de datos**: sin cambios de esquema ni nuevas migraciones Flyway; reutiliza la tabla `clientes`, la tabla `pedidos` y los índices parciales `UX_CLIENTES_WHATSAPP_ACTIVO` / `UX_CLIENTES_INSTAGRAM_ACTIVO` creados en `C-01`.
- **Desbloqueos**: junto con `C-03`, habilita `C-04` (`pedidos-y-productos-backend`) y posteriormente `C-07` (`clientes-y-modelos-frontend`).
