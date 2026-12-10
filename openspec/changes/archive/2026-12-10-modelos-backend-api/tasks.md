# Tasks — `modelos-backend-api` (`C-03`)

## 1. Entidad `Modelo` y Repositorio JPA (TDD)

- [x] 1.1 Crear `Modelo` (`elsistema/backend/src/main/java/com/spirosystem/entities/Modelo.java`) extendiendo `BaseEntity` y mapeando la tabla `modelos` de `V1__init_schema.sql`, junto con `ModeloRepository` (`elsistema/backend/src/main/java/com/spirosystem/repository/ModeloRepository.java`) incluyendo `findByIdAndActivoTrue` y `buscarActivos(q, categoria)` ordenados alfabéticamente por nombre (`activo = true`); verificar con `ModeloRepositoryTest` (H2 `MODE=PostgreSQL` + `ddl-auto=validate`) el alta mínima solo con nombre, búsqueda por texto y categoría, exclusión de inactivos y baja lógica segura cuando existe una referencia en `pedido_productos`.

## 2. DTOs, Validaciones y Servicio (TDD)

- [x] 2.1 Crear `ModeloRequest` y `ModeloResponse` en `elsistema/backend/src/main/java/com/spirosystem/dto/` con validaciones Jakarta Bean Validation (`@NotBlank` y `@Size` según columnas `120/60/500`, validación opcional `http`/`https` en `urlOrigen` y `urlPublicidadDrive`, y texto libre en `rutaArchivoLocal`); verificar con `ModeloRequestValidationTest` que payloads mínimos, enlaces válidos/inválidos, rutas locales de Windows y longitudes máximas se validan según `specs/modelos-api/spec.md`.
- [x] 2.2 Implementar `ModeloService` (`elsistema/backend/src/main/java/com/spirosystem/services/ModeloService.java`) aplicando `RN-MO-01`, `RN-MO-03` y `RN-GL-01` (normalización `trimToNull`, alta mínima solo con nombre, edición de links y rutas, filtrado por `q`/`categoria`, `ResourceNotFoundException` 404 en inexistentes/inactivos y baja lógica vía `markDeleted()` sin borrado físico); verificar con `ModeloServiceTest` cubriendo todos los escenarios de negocio y borde.

## 3. Controlador REST `/api/v1/modelos` (TDD)

- [x] 3.1 Implementar `ModeloController` (`elsistema/backend/src/main/java/com/spirosystem/controllers/ModeloController.java`) exponiendo `GET /api/v1/modelos` (`?q=`, `?categoria=`), `GET /api/v1/modelos/{id}`, `POST /api/v1/modelos`, `PUT /api/v1/modelos/{id}` y `DELETE /api/v1/modelos/{id}` usando exclusivamente DTOs y `@Valid`; verificar con `ModeloControllerTest` (`@WebMvcTest` de Spring Boot 4.2.0 + `@MockitoBean` + `GlobalExceptionHandler`) las respuestas HTTP `200`, `201`, `204`, `400` y `404`.

## 4. Verificación integral de `C-03`

- [x] 4.1 Ejecutar `.\gradlew.bat test --no-daemon` en `elsistema/backend/` (con JDK 25) y `openspec validate modelos-backend-api --strict`, confirmando toda la suite en verde sin errores de validación ni `ddl-auto=validate`.
