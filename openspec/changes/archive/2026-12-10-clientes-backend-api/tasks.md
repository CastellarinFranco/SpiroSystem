# Tasks — `clientes-backend-api` (`C-02`)

## 1. Entidad `Cliente` y Repositorio JPA (TDD)

- [x] 1.1 Crear `Cliente` (`elsistema/backend/src/main/java/com/spirosystem/entities/Cliente.java`) extendiendo `BaseEntity` y mapeando la tabla `clientes` de `V1__init_schema.sql`, junto con `ClienteRepository` (`elsistema/backend/src/main/java/com/spirosystem/repository/ClienteRepository.java`) incluyendo búsqueda case-insensitive en `nombre_completo`, `apodo`, `whatsapp` e `instagram` (`activo = true`), verificación de unicidad activa y consultas nativas sobre `pedidos` (`countPedidosActivosEnCurso` y resumen `cantidadPedidos`/`totalGastado`); verificar con `ClienteRepositoryTest` (H2 `MODE=PostgreSQL` + `ddl-auto=validate`) que todas las consultas, la exclusión de inactivos y la paridad de esquema pasan en verde.

## 2. DTOs, Reglas de Negocio y Servicio (TDD)

- [x] 2.1 Crear `ClienteRequest`, `ClienteResponse` y `ClienteResumenResponse` en `elsistema/backend/src/main/java/com/spirosystem/dto/` con validaciones Jakarta Bean Validation (`@Size` según columnas de BD y regla de identidad mínima `RN-CL-01` rechazando `nombreCompleto` y `apodo` ambos vacíos/blancos) y sin campos DNI ni correo; verificar mediante tests de validación que los payloads válidos e inválidos se comportan según `specs/clientes-api/spec.md`.
- [x] 2.2 Implementar `ClienteService` (`elsistema/backend/src/main/java/com/spirosystem/services/ClienteService.java`) con `RN-CL-01..04` y `RN-GL-01` (normalización `trimToNull`, alta/edición, rechazo `ConflictException` HTTP 409 en `whatsapp` o `instagram` duplicado en otro cliente activo, reutilización de contactos tras baja lógica, rechazo `409` al intentar dar de baja un cliente con pedidos activos en curso y baja lógica `markDeleted()` cuando no tiene pedidos en curso); verificar mediante `ClienteServiceTest` cubriendo todos los escenarios de negocio y borde.

## 3. Controlador REST `/api/v1/clientes` (TDD)

- [x] 3.1 Implementar `ClienteController` (`elsistema/backend/src/main/java/com/spirosystem/controllers/ClienteController.java`) exponiendo `GET /api/v1/clientes` (`?q=`), `GET /api/v1/clientes/{id}`, `POST /api/v1/clientes`, `PUT /api/v1/clientes/{id}` y `DELETE /api/v1/clientes/{id}` usando exclusivamente DTOs y `@Valid`; verificar mediante `ClienteControllerTest` (`@WebMvcTest` de `org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest`) las respuestas HTTP `200`, `201`, `204`, `400`, `404` y `409` integradas con `GlobalExceptionHandler`.

## 4. Verificación integral de `C-02`

- [x] 4.1 Ejecutar `.\gradlew.bat test --no-daemon` en `elsistema/backend/` (con JDK 25) y `openspec validate clientes-backend-api --strict`, confirmando toda la suite en verde sin errores de validación ni `ddl-auto=validate`.
