# Design — `clientes-backend-api` (`C-02`)

## Context

`C-01` dejó operativo el proyecto Spring Boot 4.2.0 + Java 25 (`elsistema/backend/`), el esquema Flyway en Neon PostgreSQL (`V1__init_schema.sql` con las tablas `clientes` y `pedidos`, `V2__partial_unique_indexes.sql` con `UX_CLIENTES_WHATSAPP_ACTIVO` y `UX_CLIENTES_INSTAGRAM_ACTIVO`), `BaseEntity` y `GlobalExceptionHandler`. Ver `proposal.md` para la motivación.

- **Política de diseño visual**: `Decision: no (no UI)` — este change es exclusivamente backend REST; la UI de clientes se implementará en `C-07`.

## Goals / Non-Goals

**Goals:**
- Implementar la capa completa de `clientes` respetando la arquitectura por capas TP6 (`entities`, `repository`, `dto`, `services`, `controllers`), inyección por constructor (`@RequiredArgsConstructor`) y DTOs con `@Valid`.
- Hacer cumplir `RN-CL-01..04` y `RN-GL-01` con mensajes de error uniformes (`400`, `404`, `409`) vía `GlobalExceptionHandler`.
- Mantener compatibilidad total con `spring.jpa.hibernate.ddl-auto=validate` tanto en H2 `MODE=PostgreSQL` (perfil `test`/`local`) como en PostgreSQL real (Neon).

**Non-Goals:**
- No crear la entidad JPA `Pedido` (pertenece a `C-04`), ni endpoints de modelos (`C-03`) o migración CSV (`C-10`).
- No modificar migraciones Flyway ya aplicadas (`V1` y `V2`).
- No incorporar paginación compleja en v1 salvo que haga falta más adelante; el listado ordenado de clientes activos cubre la escala actual (~70+ clientes).

## Decisions

### 1. Arquitectura en capas bajo `com.spirosystem.*`
- `entities/Cliente.java`: extiende `BaseEntity` (`activo`, `createdAt`, `updatedAt`, `deletedAt`) y mapea exactamente las columnas de `V1__init_schema.sql` (`nombre_completo` VARCHAR(120), `apodo` VARCHAR(80), `whatsapp` VARCHAR(30), `instagram` VARCHAR(80), `notas` TEXT).
- `dto/ClienteRequest.java`: Java `record` con `@Size` alineado a las longitudes de columna y `@AssertTrue` para validar `RN-CL-01` (al menos `nombreCompleto` o `apodo` no vacío tras `trim()`), evitando que entidades JPA lleguen al controller.
- `dto/ClienteResumenResponse.java` y `dto/ClienteResponse.java`: DTOs de salida inmutables (`record`). `ClienteResumenResponse` expone los datos básicos para listados/selectores (`id`, `nombreCompleto`, `apodo`, `whatsapp`, `instagram`, `createdAt`); `ClienteResponse` agrega `notas`, `updatedAt`, `cantidadPedidos` (`long`) y `totalGastado` (`BigDecimal`).
- `services/ClienteService.java`: lógica transaccional (`@Transactional` / `@Transactional(readOnly = true)`) con normalización y validación de negocio.
- `controllers/ClienteController.java`: REST controller en `/api/v1/clientes`.

### 2. Normalización y validación de identidad/contactos (`RN-CL-01`, `RN-CL-02`)
- **Decisión**: normalizar en `ClienteService` convirtiendo cadenas vacías o con solo espacios a `null` (`trimToNull`), manteniendo `whatsapp` como texto plano e `instagram` con recorte de espacios.
- **Alternativa descartada**: guardar `""` en BD. Convertir a `null` evita falsas colisiones en índices únicos parciales `WHERE whatsapp IS NOT NULL` / `WHERE instagram IS NOT NULL` y mantiene limpia la base.

### 3. Unicidad de contactos activos (`RN-CL-03`)
- **Decisión**: validar previamente en `ClienteService` contra `ClienteRepository` filtrando `activo = true` (comparación exacta en `whatsapp` normalizado y `LOWER(instagram)` en `instagram`, excluyendo el `id` propio en `PUT`), y mantener los índices parciales `UX_CLIENTES_WHATSAPP_ACTIVO` / `UX_CLIENTES_INSTAGRAM_ACTIVO` de `V2` como segunda barrera en PostgreSQL.
- **Motivo**: permite devolver mensajes claros `409 Conflict` (`ConflictException`) tanto en PostgreSQL como en H2 `MODE=PostgreSQL` (donde `V2` no se ejecuta en perfil `test`).

### 4. Consultas hacia `pedidos` sin acoplarse a `C-04` (`RN-CL-04`, `US-003`)
- **Decisión**: implementar en `ClienteRepository` consultas `@Query(nativeQuery = true)` sobre la tabla `pedidos` ya creada por `V1__init_schema.sql`:
  - `countPedidosActivosEnCurso(Long clienteId)`: cuenta filas en `pedidos` con `cliente_id = :clienteId AND activo = TRUE AND estado NOT IN ('ENTREGADO', 'CANCELADO')`. Si es `> 0`, `ClienteService.eliminar` lanza `ConflictException` (`409`).
  - `obtenerResumenPedidos(Long clienteId)` (proyección interfaz): devuelve `COUNT(id)` y `COALESCE(SUM(monto_total), 0)` de `pedidos` donde `cliente_id = :clienteId AND activo = TRUE AND estado <> 'CANCELADO'`.
- **Alternativa descartada**: crear un esqueleto parcial de `Pedido` en `C-02`. Evitarlo mantiene `C-02` desacoplado de `C-04` y sin conflictos en paralelo con `C-03`.

### 5. Contrato REST `/api/v1/clientes`

| Método | Ruta | Query / Body | Respuesta éxito | Errores posibles |
|---|---|---|---|---|
| `GET` | `/api/v1/clientes` | `?q=` opcional | `200 OK` `List<ClienteResumenResponse>` | — |
| `GET` | `/api/v1/clientes/{id}` | — | `200 OK` `ClienteResponse` | `404 NOT_FOUND` |
| `POST` | `/api/v1/clientes` | `ClienteRequest` (`@Valid`) | `201 Created` `ClienteResponse` | `400 VALIDATION_ERROR`, `409 CONFLICT` |
| `PUT` | `/api/v1/clientes/{id}` | `ClienteRequest` (`@Valid`) | `200 OK` `ClienteResponse` | `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 CONFLICT` |
| `DELETE` | `/api/v1/clientes/{id}` | — | `204 No Content` | `404 NOT_FOUND`, `409 CONFLICT` |

## Risks / Trade-offs

- **[Búsqueda con `LIKE` sin índice trigram]** → Para la escala de Spiro (cientos de clientes) un `LOWER(...) LIKE CONCAT('%', LOWER(:q), '%')` sobre `activo = TRUE` es instantáneo y portátil entre H2 y PostgreSQL; si crece a miles, se podrá sumar índice `pg_trgm` en una migración futura.
- **[Concurrencia simultánea en alta con mismo contacto en PostgreSQL]** → La verificación en servicio cubre H2 y flujos normales; los índices parciales de `V2` protegen PostgreSQL frente a race conditions (aunque para un operador único es marginal). Si ocurre `DataIntegrityViolationException` de unicidad, en la etapa de servicio/global se puede mantener o traducir cleanly si hace falta.
