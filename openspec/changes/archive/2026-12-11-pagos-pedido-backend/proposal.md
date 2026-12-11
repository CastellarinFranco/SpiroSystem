# Proposal — `pagos-pedido-backend` (`C-05`)

## Why

Spiro necesita registrar señas, pagos parciales, saldos y pagos totales de cada pedido con trazabilidad por medio de pago (`EFECTIVO` o `TRANSFERENCIA`) y recálculo automático del estado financiero del pedido (`RN-PE-06`, `Flujo 3`), eliminando errores manuales de sumas o fechas de saldo al combinar efectivo y transferencia o al anular un pago cargado por error. Con `C-04` archivado, Gate 3 habilita este módulo de gobernanza **CRÍTICA**.

## What Changes

- Se crea el enum `TipoPago` (`SENA`, `PARCIAL`, `SALDO`, `TOTAL`) y la entidad JPA `PagoPedido` (extendiendo `BaseEntity`) mapeada a la tabla `pagos_pedido` de `V1__init_schema.sql`.
- Se crea `PagoPedidoRepository` con consultas filtradas por `activo = TRUE` ordenadas por fecha/ID para el pedido padre.
- Se implementa `PagoService` cumpliendo `RN-PE-06`, `RN-PE-02` y `RN-GL-01`:
  - Alta de pagos individuales (`monto > 0`, `medioPago` estrictamente `EFECTIVO` o `TRANSFERENCIA`, rechazando `MIXTO` y pedidos `CANCELADO` con HTTP `400`).
  - Recálculo transaccional automático sobre `pedidos`: actualiza `montoPagado`, `montoSena`, `fechaSenado`, `fechaEstimada` (`+14 días` si faltaba al registrar seña), `fechaSaldado` (se asigna al alcanzar `montoTotal` y se limpia si una anulación vuelve a dejar saldo) y `medioPago` consolidado (`EFECTIVO`, `TRANSFERENCIA`, `MIXTO` o `null`).
  - Anulación lógica (`DELETE` lógico) mediante `markDeleted()` sin `DELETE` físico, recalculando inmediatamente todos los totales derivados en el pedido padre.
- Se exponen DTOs (`PagoPedidoRequest`, `PagoPedidoResponse`) y `PagoController` bajo `/api/v1/pedidos/{pedidoId}/pagos` (`GET`, `POST`, `DELETE /{pagoId}`), con suite TDD completa en `elsistema/backend/`.
- **Fuera de alcance**: trabajos de impresión y bitácora (`C-06`), pantalla React de pagos (`C-08`), reportes comerciales (`C-09`), migración CSV (`C-10`) y pasarelas de pago externas.

## Capabilities

### New Capabilities
- `pagos-api`: registro, consulta y anulación lógica de pagos/señas de pedidos con recálculo transaccional automático de totales, fechas y medio de pago consolidado (`RN-PE-06`, `RN-GL-01`).

### Modified Capabilities

## Impact

- **Código afectado**: nuevos archivos en `elsistema/backend/src/main/java/com/spirosystem/{enums,entities,repository,dto,services,controllers}/` y tests en `elsistema/backend/src/test/java/com/spirosystem/`.
- **Base de datos**: sin nuevas migraciones Flyway; reutiliza la tabla `pagos_pedido`, su FK `ON DELETE RESTRICT` hacia `pedidos` y el índice parcial `idx_pagos_pedido_fk_activo` creados en `C-01`.
- **Desbloqueos**: junto con `C-06`, habilita Gate 4 (`C-08`, `C-09`, `C-10`).
