# Proposal — `pedidos-pagos-y-trabajos-frontend` (`C-08`)

## Why

Con las APIs REST de Pedidos (`C-04`), Pagos (`C-05`) y Trabajos de Impresión (`C-06`) junto con los módulos React de Clientes y Modelos (`C-07`) ya listos, el operador necesita gestionar todo el ciclo operativo diario desde la SPA: tomar consultas y pedidos multi-producto (vinculando clientes existentes o creando nuevos sin salir del pedido), registrar señas/pagos con excepciones manuales confirmadas, y operar la cola de trabajos de impresión ligada a la bitácora de modelos.

## What Changes

- Implementar `features/pedidos/` conectado a `/api/v1/pedidos` y `/api/v1/pedidos/{pedidoId}/pagos`:
  - Vistas rápidas (`Todos`, `Solicitados`, `Por imprimir`, `Con saldo pendiente`, `Entregas de la semana`, `Atrasados`) y panel de filtros (búsqueda por `#`/cliente/producto, estado, saldo, medio de pago).
  - Tabla en ancho completo con columnas separadas para `Seña` y `Total`, expandible con transición simétrica a detalle de pedido (KPIs financieros, productos con estado independiente, historial de pagos, botón `Marcar entregado`, `Cancelar pedido` en rojo y `Eliminar`).
  - Modal centrado `Nuevo pedido` / `Editar pedido` con selector de cliente vía `ClientePickerModal` (`Buscar cliente`) + acceso directo `+ Nuevo cliente` reutilizando `ClienteFormModal` (`C-07`) y vinculándolo automáticamente; alta multi-producto con soporte `A cotizar`, fecha estimada editable (`+14 días` por defecto), registro inicial de seña y modal explícito para confirmar excepciones comerciales (`excepcionSena`, `excepcionPlazo`, `excepcionEntrega`).
  - Modal `Registrar pago` (`SENA`, `PARCIAL`, `SALDO`, `TOTAL` en `EFECTIVO` o `TRANSFERENCIA`) y anulación con confirmación recalculando `Pagado`, `Saldo`, `Mixto` y `Saldado`.
- Implementar `features/trabajos/` conectado a `/api/v1/trabajos-impresion` y `/api/v1/modelos/{id}/bitacora`:
  - Cola de trabajos ordenada por `fechaEstimada`, filtrable por búsqueda y estado (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`), en ancho completo expandible a detalle.
  - Acciones rápidas de estado (`Iniciar impresión`, `Marcar impreso`, `Volver a pendiente`), edición en modal de parámetros técnicos opcionales (filamento, gramos, horas, resultado `BIEN` / `CON_DETALLES` / `PROBLEMA_DETECTADO` y notas) y consulta directa en solo lectura de la bitácora del modelo asociado.
- Agregar `shared/components/ClientePickerModal.tsx` y `shared/components/ModeloPickerModal.tsx` reutilizando los modales de creación de `C-07`, e integrar `<PedidosView />` y `<TrabajosView />` en `AppShell.tsx`.

## Capabilities

### New Capabilities
- `pedidos-y-trabajos-ui`: Interfaz operativa React + TypeScript para pedidos multi-producto, cobros/señas, excepciones manuales confirmadas y cola de trabajos de impresión con acceso directo a la bitácora técnica.

### Modified Capabilities
<!-- No se modifican requerimientos de las APIs backend ni de clientes-y-modelos-ui. -->

## Impact

- **Frontend (`elsistema/frontend/src/`)**: nuevos módulos `features/pedidos/`, `features/trabajos/`, pickers compartidos en `shared/components/`, integración en `AppShell.tsx` y tests Vitest / Testing Library.
- **Diseño (`openspec/changes/pedidos-pagos-y-trabajos-frontend/mockups/`)**: mockup HTML interactivo (`pedidos-y-trabajos.html`) para aprobación del usuario antes de implementar (`system-and-mockups`).
- **Backend / Base de datos**: sin cambios (consume directamente los endpoints ya verificados en `C-02` a `C-06`).
