# Tasks — `pagos-pedido-backend` (`C-05`)

## 1. Enum `TipoPago`, Entidad `PagoPedido` y Repositorio JPA (TDD)

- [x] 1.1 Crear `TipoPago` (`elsistema/backend/src/main/java/com/spirosystem/enums/TipoPago.java`), `PagoPedido` (`entities/PagoPedido.java`) extendiendo `BaseEntity` y mapeando la tabla `pagos_pedido` de `V1__init_schema.sql`, y `PagoPedidoRepository` (`repository/PagoPedidoRepository.java`) con `findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc` y `findByIdAndPedidoIdAndActivoTrue`; verificar con `PagoPedidoRepositoryTest` (H2 `MODE=PostgreSQL` + `ddl-auto=validate`) la persistencia, exclusión de anulados lógicamente y paridad de esquema.

## 2. DTOs y `PagoService` con Recálculo Transaccional (TDD)

- [x] 2.1 Crear `PagoPedidoRequest` y `PagoPedidoResponse` en `dto/` con validaciones Jakarta Bean Validation (`@NotNull`, `@DecimalMin(value = "0.01")`, `@Size(max = 255)`); verificar con `PagoPedidoRequestValidationTest` que montos <= 0, campos obligatorios faltantes y observaciones extensas se rechazan correctamente.
- [x] 2.2 Implementar `PagoService` (`services/PagoService.java`) aplicando `RN-PE-06`, `RN-PE-02` y `RN-GL-01` (rechazo `400` en pedido `CANCELADO` o medio `MIXTO`, alta de seña con cálculo `+14 días` si faltaba `fechaEstimada`, consolidación `EFECTIVO`/`TRANSFERENCIA`/`MIXTO`, actualización y limpieza de `fechaSaldado`, anulación lógica vía `markDeleted()` sin `DELETE` físico y recálculo exacto en el pedido padre); verificar con `PagoServiceTest` todos los escenarios felices y de borde.

## 3. Controlador REST `/api/v1/pedidos/{pedidoId}/pagos` (TDD)

- [x] 3.1 Implementar `PagoController` (`controllers/PagoController.java`) exponiendo `GET /api/v1/pedidos/{pedidoId}/pagos`, `POST /api/v1/pedidos/{pedidoId}/pagos` y `DELETE /api/v1/pedidos/{pedidoId}/pagos/{pagoId}` usando exclusivamente DTOs y `@Valid`; verificar con `PagoControllerTest` (`@WebMvcTest` Spring Boot 4.2.0 + `@MockitoBean` + `GlobalExceptionHandler`) las respuestas HTTP `200`, `201`, `204`, `400` y `404`.

## 4. Verificación integral de `C-05`

- [x] 4.1 Ejecutar `.\gradlew.bat test --no-daemon --rerun-tasks` en `elsistema/backend/` (con JDK 25) y `openspec validate pagos-pedido-backend --strict`, confirmando toda la suite en verde y sin regresiones.
