# Tasks — `pedidos-y-productos-backend` (`C-04`)

## 1. Enums, Entidades y Repositorios JPA (TDD)

- [x] 1.1 Crear los enums `EstadoPedido`, `EstadoProducto` y `MedioPago` (`elsistema/backend/src/main/java/com/spirosystem/enums/`) junto con `Pedido` y `PedidoProducto` (`entities/`) extendiendo `BaseEntity`, más `PedidoRepository` y `PedidoProductoRepository` (`repository/`) con búsqueda de pedidos activos, `findMaxNumeroPedido`, verificación de unicidad de `numeroPedido` y filtros operativos (`EN_CONSULTA`, `POR_IMPRIMIR`, `SALDO_PENDIENTE`, `ENTREGAS_SEMANA`, `ATRASADOS`); verificar con `PedidoRepositoryTest` (H2 `MODE=PostgreSQL` + `ddl-auto=validate`) que las entidades coinciden con `V1__init_schema.sql`, persisten pedidos en consulta sin precio y filtran correctamente excluyendo inactivos.

## 2. Excepción 400, DTOs y Reglas Comerciales en `PedidoService` (TDD)

- [x] 2.1 Crear `BadRequestException` (`exceptions/`) con handler HTTP `400` en `GlobalExceptionHandler`, y crear los DTOs `PedidoRequest`, `PedidoProductoRequest`, `EntregarPedidoRequest`, `ActualizarEstadoProductoRequest`, `PedidoResponse`, `PedidoResumenResponse` y `PedidoProductoResponse` (`dto/`) con validaciones Jakarta Bean Validation (`@NotNull`, `@NotEmpty`, `@Positive`, `@DecimalMin("0.00")`); verificar con `PedidoRequestValidationTest` que payloads válidos (incluyendo precios `null`) e inválidos (sin productos, cantidad <= 0, montos negativos) responden según `specs/pedidos-api/spec.md`.
- [x] 2.2 Implementar `PedidoService` (`services/PedidoService.java`) con `RN-PE-01..05`, `RN-PE-07..08` y `RN-GL-01`: alta en consulta sin precio, correlatividad `numeroPedido` + rechazo `409` en duplicado, cálculo automático/editable de `montoTotal` y `fechaEstimada = fechaBase + 14 días`, excepciones HTTP `422` (`BusinessRuleException`) para seña < 50% (`excepcionSena`), plazo fuera de 7–30 días (`excepcionPlazo`) y entrega con saldo pendiente (`excepcionEntrega`), avance independiente de productos con promoción automática a `REALIZADO`, cancelación (`CANCELADO`) y baja lógica universal sin `DELETE` físico; verificar con `PedidoServiceTest` todos los escenarios felices y de borde.

## 3. Controlador REST `/api/v1/pedidos` (TDD)

- [x] 3.1 Implementar `PedidoController` (`controllers/PedidoController.java`) exponiendo `GET /api/v1/pedidos` (`?estado=`, `?clienteId=`, `?q=`, `?filtro=`), `GET /api/v1/pedidos/{id}`, `POST /api/v1/pedidos`, `PUT /api/v1/pedidos/{id}`, `PATCH /api/v1/pedidos/{id}/productos/{productoId}/estado`, `PATCH /api/v1/pedidos/{id}/entregar`, `PATCH /api/v1/pedidos/{id}/cancelar` y `DELETE /api/v1/pedidos/{id}` usando exclusivamente DTOs y `@Valid`; verificar con `PedidoControllerTest` (`@WebMvcTest` Spring Boot 4.2.0 + `@MockitoBean` + `GlobalExceptionHandler`) los códigos HTTP `200`, `201`, `204`, `400`, `404`, `409` y `422` (con `confirmationField` y `requiresExceptionConfirmation: true`).

## 4. Verificación integral de `C-04`

- [x] 4.1 Ejecutar `.\gradlew.bat test --no-daemon --rerun-tasks` en `elsistema/backend/` (con JDK 25) y `openspec validate pedidos-y-productos-backend --strict`, confirmando toda la suite en verde y sin regresiones en `C-01`, `C-02` ni `C-03`.
