# Tasks — `trabajos-impresion-y-bitacora-backend` (`C-06`)

## 1. Enums, Entidad `TrabajoImpresion` y Repositorio JPA (TDD)

- [x] 1.1 Crear `EstadoTrabajo` (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`), `ResultadoBitacora` (`BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`), la entidad `TrabajoImpresion` extendiendo `BaseEntity` mapeada a `trabajos_impresion` de `V1__init_schema.sql`, y `TrabajoImpresionRepository` con consultas `JOIN FETCH` para la cola operativa, búsqueda activa y bitácora por modelo; verificar con `TrabajoImpresionRepositoryTest` (H2 `MODE=PostgreSQL` + `ddl-auto=validate`) la paridad de esquema, exclusión de eliminados lógicamente y orden de cola/bitácora.

## 2. DTOs y `TrabajoImpresionService` (TDD)

- [x] 2.1 Crear `TrabajoImpresionRequest`, `ActualizarTrabajoImpresionRequest`, `TrabajoImpresionResponse` y `BitacoraModeloEntryResponse` en `dto/` con validaciones Bean Validation (`@NotNull`, `@DecimalMin("0.01")`, `@Digits(integer=8, fraction=2)` en `cantidadFilamentoG`, `@Digits(integer=4, fraction=2)` en `horasImpresion`, `@Size` y validación URL http/https opcional en `urlFotoResultado`); verificar con `TrabajoImpresionRequestValidationTest` que montos/horas <= 0, precisiones inválidas y URLs no HTTP(S) se rechazan correctamente.
- [x] 2.2 Implementar `TrabajoImpresionService` aplicando `RN-TI-01..03`, `RN-MO-02`, `RN-PE-08`, `RN-PE-03` y `RN-GL-01` (rechazo `404`/`400` en ítem o pedido inactivo/cancelado/entregado, transiciones `PENDIENTE`/`IMPRIMIENDO`/`IMPRESO`, retorno a `PENDIENTE`/`PENDIENTE_IMPRESION` conservando nota de `PROBLEMA_DETECTADO`, promoción del pedido a `REALIZADO` validando seña mínima en `SOLICITADO`, baja lógica sin `DELETE` físico y consulta de bitácora por modelo); verificar con `TrabajoImpresionServiceTest` e integración real en H2 (`TrabajoImpresionIntegrationTest`).

## 3. Controladores REST (`/api/v1/trabajos-impresion` y `/api/v1/modelos/{id}/bitacora`) (TDD)

- [x] 3.1 Implementar `TrabajoImpresionController` (`GET`, `GET /{id}`, `POST`, `PATCH /{id}`, `DELETE /{id}` lógico) y agregar `GET /api/v1/modelos/{id}/bitacora` en `ModeloController` usando exclusivamente DTOs y `@Valid`; verificar con `TrabajoImpresionControllerTest` y la actualización de `ModeloControllerTest` (`@WebMvcTest` + `@MockitoBean` + `GlobalExceptionHandler`) los códigos HTTP `200`, `201`, `204`, `400`, `404` y `422`.

## 4. Verificación integral de `C-06`

- [x] 4.1 Ejecutar `.\gradlew.bat test --rerun-tasks --console=plain` en `elsistema/backend/` y `openspec validate trabajos-impresion-y-bitacora-backend --strict`, confirmando toda la suite en verde sin regresiones.
