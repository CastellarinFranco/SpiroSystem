# Tasks — `pedidos-pagos-y-trabajos-frontend` (`C-08`)

## 1. Tipos, Clientes API y Pickers Compartidos (TDD)

- [x] 1.1 Crear `features/pedidos/types.ts`, `features/pedidos/pedidosApi.ts`, `features/trabajos/types.ts`, `features/trabajos/trabajosApi.ts`, `shared/components/ClientePickerModal.tsx` y `shared/components/ModeloPickerModal.tsx` (reutilizando `ClienteFormModal` y `ModeloFormModal`); verificar con tests Vitest (`pedidosApi.test.ts`, `trabajosApi.test.ts` y `Pickers.test.tsx`) los query params, payloads, propagación de `ApiError` (`400`/`409`/`422`) y vinculación directa de nuevos clientes/modelos.

## 2. Módulo de Pedidos, Pagos y Excepciones (`features/pedidos/`, TDD)

- [x] 2.1 Implementar `PedidoFormView.tsx`, `CambiarEstadoPedidoModal.tsx`, `EntregarPedidoModal.tsx`, `PagoFormModal.tsx`, `ExceptionConfirmModal.tsx`, `PedidosView.tsx` y `PedidosView.css` siguiendo el mockup aprobado (`mockups/pedidos-y-trabajos.html`): vistas rápidas, filtros, columnas separadas `Seña` y `Total`, botones limpios por fila (`Ver`, `Cambiar estado`, `Editar`), modal amplio `Cambiar estado` sólo para progreso (`Abonó seña`, `Abonó total`, `Pasar a pendiente (sin seña)`, `Realizado`, `Volver a pendiente`, `Cancelar pedido` sólo en `Solicitado`/`Pendiente de impresión`), casilla independiente `Entregado` con popup `¿Querés dar por finalizado el pedido?` y excepción con motivo si aún no se abonó el total, detalle expandible simétrico, página dedicada de alta/edición (`Volver a pedidos`, filas de productos con `Cantidad` separada y rotulada, `Total estimado` + `Seña sugerida (50%)`, estado derivado automáticamente sin selector manual mediante `Abonó seña` / `Abonó total` desmarcadas por defecto y validación estricta `seña <= total`), vinculación/creación de cliente y modelo dentro del pedido, soporte `A cotizar`, `+14 días` editable, confirmación de excepciones (`422`), pagos parciales/anulación (`Mixto` / `Saldado`, bloqueando pagos mayores al saldo pendiente) y eliminación; verificar con `PedidosView.test.tsx`.

## 3. Módulo de Cola de Trabajos y Bitácora (`features/trabajos/`, TDD)

- [x] 3.1 Implementar `TrabajoTechModal.tsx`, `TrabajosView.tsx` y `TrabajosView.css` siguiendo el mockup aprobado: cola ordenada por `fechaEstimada`, filtros por texto y estado (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`), detalle expandible simétrico con acciones de estado (`Iniciar impresión`, `Marcar impreso`, `Volver a pendiente`), edición de parámetros técnicos opcionales y visualización de bitácora del modelo asociado; verificar con `TrabajosView.test.tsx`.

## 4. Integración en `AppShell` (TDD)

- [x] 4.1 Conectar `<PedidosView />` y `<TrabajosView />` en las pestañas `Pedidos` y `Trabajos` de `elsistema/frontend/src/shared/layout/AppShell.tsx`, actualizando `AppShell.test.tsx`.

## 5. Verificación integral de `C-08`

- [x] 5.1 Ejecutar `npm test -- --run` y `npm run build` en `elsistema/frontend/`, confirmar `0` usos de `any`, `0` emojis y textos sin jerga interna, y validar `openspec validate pedidos-pagos-y-trabajos-frontend --strict`.
