# Design — `modelos-backend-api` (`C-03`)

## Context

`C-01` dejó operativa la infraestructura Spring Boot 4.2.0 + Java 25 (`elsistema/backend/`), la tabla `modelos` en `V1__init_schema.sql` (junto con la FK `ON DELETE RESTRICT` desde `pedido_productos.modelo_id`), los índices `IDX_MODELOS_CATEGORIA` e `IDX_MODELOS_NOMBRE_ACTIVO`, `BaseEntity` y `GlobalExceptionHandler`. Ver `proposal.md` para la motivación.

- **Política de diseño visual**: `Decision: no (no UI)` — cambio exclusivamente backend REST; la interfaz de biblioteca de modelos corresponde a `C-07`.

## Goals / Non-Goals

**Goals:**
- Implementar la capa completa de `modelos` siguiendo el mismo patrón TP6 establecido en `C-02` (`entities`, `repository`, `dto`, `services`, `controllers`, `@RequiredArgsConstructor`, DTOs `record` con `@Valid`).
- Garantizar cumplimiento de `RN-MO-01` (solo `nombre` obligatorio), `RN-MO-03` (baja lógica segura conservando historial en `pedido_productos`), `RN-GL-01` (cero `DELETE` físicos) y `RN-GL-03` (sin binarios).
- Mantener paridad total con `spring.jpa.hibernate.ddl-auto=validate` en H2 `MODE=PostgreSQL` y Neon PostgreSQL.

**Non-Goals:**
- No implementar `GET /api/v1/modelos/{id}/bitacora` (depende de `TrabajoImpresion`, que entra en `C-06`).
- No imponer unicidad estricta en `nombre` de modelo (en la operación real pueden existir variantes o modelos con nombres similares en categorías distintas).
- No modificar migraciones Flyway existentes (`V1` y `V2`).

## Decisions

### 1. Arquitectura en capas bajo `com.spirosystem.*`
- `entities/Modelo.java`: extiende `BaseEntity` y mapea la tabla `modelos` (`id`, `nombre` `VARCHAR(120)` NOT NULL, `categoria` `VARCHAR(60)`, `url_origen` `VARCHAR(500)`, `ruta_archivo_local` `VARCHAR(500)`, `url_publicidad_drive` `VARCHAR(500)`, `notas_tecnicas` `TEXT`).
- `dto/ModeloRequest.java`: Java `record` con `@NotBlank` + `@Size(max = 120)` en `nombre`, `@Size(max = 60)` en `categoria`, `@Size(max = 500)` en `urlOrigen`, `rutaArchivoLocal` y `urlPublicidadDrive`, y validación `@AssertTrue` para comprobar esquema `http://` o `https://` en `urlOrigen` y `urlPublicidadDrive` únicamente cuando se informan (no vacíos).
- `dto/ModeloResponse.java`: Java `record` con `id`, `nombre`, `categoria`, `urlOrigen`, `rutaArchivoLocal`, `urlPublicidadDrive`, `notasTecnicas`, `createdAt`, `updatedAt`.
- `repository/ModeloRepository.java`: `findByIdAndActivoTrue(Long id)` y consulta JPQL `buscarActivos(@Param("q") String q, @Param("categoria") String categoria)` filtrando `m.activo = true`, coincidencia exacta case-insensitive en `categoria` cuando `:categoria IS NOT NULL` y búsqueda case-insensitive en `nombre`, `categoria` o `notasTecnicas` cuando `:q IS NOT NULL`, ordenada por `LOWER(m.nombre) ASC, m.id ASC`.
- `services/ModeloService.java`: `@Transactional(readOnly = true)` a nivel clase y `@Transactional` en `crear`, `actualizar`, `eliminar`; aplica `trimToNull` en todos los campos opcionales y `trim()` en `nombre`.
- `controllers/ModeloController.java`: REST controller en `/api/v1/modelos`.

### 2. Validación diferenciada entre enlaces web y ruta local (`RN-MO-01`, `RN-GL-03`)
- **Decisión**: validar que `urlOrigen` y `urlPublicidadDrive` (si están informados) inicien con `http://` o `https://` y sean URIs sintácticamente válidos con host; dejar `rutaArchivoLocal` como texto libre recortado (soporta rutas Windows como `C:\...`, `D:\...` o rutas UNC sin restricciones de URL).
- **Alternativa descartada**: usar `@URL` sobre `rutaArchivoLocal` (rompería rutas de Windows) o no validar `urlOrigen`/`urlPublicidadDrive` (permitiría cargar enlaces rotos o `javascript:` en la UI de `C-07`).

### 3. Baja lógica segura con referencias en `pedido_productos` (`RN-MO-03`, `RN-GL-01`)
- **Decisión**: `DELETE /api/v1/modelos/{id}` ejecuta `modelo.markDeleted()` (`activo = false`, `deletedAt = Instant.now()`) y guarda la entidad, sin invocar nunca `delete`/`deleteById`. Así, incluso cuando un modelo esté referenciado por `pedido_productos.modelo_id` (`ON DELETE RESTRICT`), la baja lógica funciona sin romper integridad referencial y conserva el historial de pedidos y bitácora.
- **Alternativa descartada**: bloquear baja lógica si el modelo fue usado en algún pedido histórico. Eso impediría depurar el catálogo de modelos viejos que ya no se ofrecen.

### 4. Contrato REST `/api/v1/modelos`

| Método | Ruta | Query / Body | Respuesta éxito | Errores posibles |
|---|---|---|---|---|
| `GET` | `/api/v1/modelos` | `?q=` y `?categoria=` opcionales | `200 OK` `List<ModeloResponse>` | — |
| `GET` | `/api/v1/modelos/{id}` | — | `200 OK` `ModeloResponse` | `404 NOT_FOUND` |
| `POST` | `/api/v1/modelos` | `ModeloRequest` (`@Valid`) | `201 Created` `ModeloResponse` | `400 VALIDATION_ERROR` |
| `PUT` | `/api/v1/modelos/{id}` | `ModeloRequest` (`@Valid`) | `200 OK` `ModeloResponse` | `400 VALIDATION_ERROR`, `404 NOT_FOUND` |
| `DELETE` | `/api/v1/modelos/{id}` | — | `204 No Content` | `404 NOT_FOUND` |

## Risks / Trade-offs

- **[Cambios de ruta local en Windows]** → `rutaArchivoLocal` se guarda como texto plano editable para actualizarla fácilmente si cambian carpetas; no se intenta acceder al disco desde el backend.
- **[Búsqueda `LIKE` sobre `notasTecnicas`]** → En la escala de Spiro (decenas/cientos de modelos) la consulta JPQL sobre `activo = true` es inmediata y 100% compatible entre H2 y PostgreSQL.
