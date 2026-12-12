# Design — `pedidos-pagos-y-trabajos-frontend` (`C-08`)

## Context

Los contratos REST de Pedidos (`C-04`), Pagos (`C-05`), Trabajos de Impresión y Bitácora (`C-06`) están operativos y probados en `elsistema/backend/`, y `C-07` dejó implementados los componentes compartidos (`ModalDialog`, `ConfirmDeleteModal`, `StatusBadge`, `Icons`, `useToast`, `ui-primitives.css`) junto con los modales reutilizables `ClienteFormModal` y `ModeloFormModal`.

## Design Stage (`system-and-mockups`)

- **Decision**: `yes` (requerido por política `Mode: system-and-mockups` en `design-system/README.md`).
- **Approval**: `approved` (aprobado por el usuario el 2026-12-12 tras integrar el encabezado del pedido en los modales de cambio de estado y entrega).
- **Mockup de referencia**: [mockups/pedidos-y-trabajos.html](./mockups/pedidos-y-trabajos.html)
- **Lineamientos visuales aplicados**:
  - Paleta oficial de `design-system/tokens.css` (`#4C182E` / `#F0BB31`, superficies cálidas, carbón `#22161B`) y badges oficiales: `Solicitado` / `Excepción aplicada` en amarillo translúcido (`--status-warn-*`), `Pendiente de impresión` / `Imprimiendo` en violeta (`--status-info-*`), `Realizado` / `Entregado` / `Impreso` en verde (`--status-ok-*`), y `Cancelado` / `Problema detectado` en rojo (`--status-danger-*`).
  - Lenguaje cotidiano claro sin jerga interna ni prefijos HTTP (`422`, `409`, `baja lógica`, `RN-PE-*`).
  - Maestro-detalle interactivo en ancho completo por defecto con transición simétrica de apertura y cierre (`220ms`), **página dedicada (`PedidoFormView`)** para alta y edición de pedidos (con `Volver a pedidos`, filas de productos con etiquetas explícitas `Cantidad` / `Precio unitario ($)` / `Subtotal`, pie con `Total estimado` y `Seña sugerida (50%)`, derivación automática de estado sin selector manual mediante casillas exclusivas `Abonó seña` / `Abonó total`, sin pago por defecto y bloqueo de seña > total), acciones de tabla limpias consistentes con Clientes (`Ver`, `Cambiar estado`, `Editar`, sin desplegable), **modal amplio `Cambiar estado`** (~780px) en 2 pasos solo para estados de progreso (`Solicitado` → `Pendiente de impresión` → `Realizado`, `Abonó total`, `Cancelar`), **columna/casilla independiente `Entregado`** que abre un popup `¿Querés dar por finalizado el pedido?` (con advertencia + motivo de excepción si aún no se abonó el total, ej. familiar que paga después), y modales centrados (`ModalDialog`) para selectores (`Buscar cliente`/`Buscar modelo`), altas rápidas inline, pagos parciales y confirmaciones destructivas.

## Goals / Non-Goals

**Goals:**
- Construir `features/pedidos/` y `features/trabajos/` en TypeScript estricto (`0` `any`, `0` emojis) consumiendo `apiRequest<T>` / `ApiError`.
- Reutilizar `ClienteFormModal` y `ModeloFormModal` desde `C-07` mediante nuevos selectores compartidos (`ClientePickerModal` y `ModeloPickerModal`) para vincular clientes y modelos existentes o recién creados sin abandonar el formulario del pedido.
- Manejar limpiamente los rechazos HTTP `422` de excepciones comerciales (`excepcionSena`, `excepcionPlazo`, `excepcionEntrega`) abriendo un modal de confirmación específico y reenviando automáticamente con el flag confirmado.

**Non-Goals:**
- No implementar Reportes (`C-09`) ni Migración CSV (`C-10`).
- No modificar archivos de `elsistema/backend/`.
- No agregar librerías externas de UI ni CSS-in-JS.

## Decisions

### 1. Pickers compartidos + reutilización de modales de `C-07`
- `elsistema/frontend/src/shared/components/ClientePickerModal.tsx`: modal buscador por nombre/apodo, WhatsApp o Instagram usando `listarClientes`; incluye botón `+ Nuevo cliente` que abre `ClienteFormModal` (`mode="create"`) y, al guardar, selecciona automáticamente al nuevo cliente en el pedido.
- `elsistema/frontend/src/shared/components/ModeloPickerModal.tsx`: modal buscador de catálogo por nombre/categoría usando `listarModelos`; incluye botón `+ Nuevo modelo` que abre `ModeloFormModal` (`mode="create"`) y asigna automáticamente el modelo al ítem del pedido.

### 2. Arquitectura por feature (`pedidos` y `trabajos`)
- `elsistema/frontend/src/features/pedidos/`:
  - `types.ts`: `EstadoPedido`, `EstadoProducto`, `MedioPago`, `TipoPago`, `PedidoResumen`, `PedidoDetalle`, `PedidoProducto`, `PedidoRequest`, `PagoPedido`, `PagoPedidoRequest`, `FiltroRapidoPedido`.
  - `pedidosApi.ts`: `listarPedidos(params, signal?)`, `obtenerPedido(id, signal?)`, `crearPedido(payload)`, `actualizarPedido(id, payload)`, `actualizarEstadoProducto(pedidoId, productoId, estadoProducto)`, `entregarPedido(id, payload?)`, `cancelarPedido(id)`, `eliminarPedido(id)`, `listarPagos(pedidoId, signal?)`, `registrarPago(pedidoId, payload)`, `anularPago(pedidoId, pagoId)`.
  - `PedidoFormView.tsx`: vista dedicada de pantalla completa (`Volver a pedidos`) con borrador aislado, cálculo de `fechaEstimada` (`fechaBase + 14 días` editable), indicador de estado automático de solo lectura (sin selector manual de estado), editor de múltiples ítems con columnas separadas y rotuladas (`Producto / descripción`, `Cantidad`, `Precio unitario ($)` opcional / `A cotizar`, `Subtotal`, `modeloId` opcional), resumen al pie con `Total estimado` y `Seña sugerida (50%)`, casillas mutuamente excluyentes desmarcadas por defecto en alta (`Abonó seña` y `Abonó total` — ninguna marcada ⇒ `SOLICITADO` sin pagos; cualquiera marcada ⇒ `PENDIENTE_IMPRESION` registrando `SENA` ≤ total o `TOTAL` = 100% del total; en edición los pagos se gestionan desde el detalle del pedido) y orquestación de `ExceptionConfirmModal` si el backend devuelve `ApiError` con `confirmationField`.
  - `CambiarEstadoPedidoModal.tsx`: modal amplio en 2 pasos sólo para estados de progreso. Significado de estados: `SOLICITADO` = registrado pero sin pago o producto aún por definir (editable); `PENDIENTE_IMPRESION` = abonó seña o total, falta imprimir; `REALIZADO` = ya impreso, puede faltar cobrar saldo o entregar. Opciones: en `Solicitado` → `Abonó seña`, `Abonó total`, `Pasar a pendiente (sin seña)`; en `Pendiente de impresión` → `Marcar como Realizado`, `Abonó total` si hay saldo; en `Realizado` → `Abonó total` si hay saldo, `Volver a pendiente`; `Cancelar pedido` sólo en `Solicitado` y `Pendiente de impresión` (un pedido `Realizado` ya no se puede cancelar). Paso 2: confirmación con restricciones (sin seña / seña < 50% / cancelar) y medio de pago cuando corresponde. **No** incluye la entrega.
  - `EntregarPedidoModal.tsx`: popup disparado al tildar la casilla `Entregado` (en la tabla o el detalle); pregunta `¿Querés dar por finalizado el pedido?` y, si aún hay saldo, total indefinido o el pedido no está `Realizado`, advierte y pide motivo opcional de excepción (`excepcionEntrega` + `notasExcepcion`) antes de llamar `entregarPedido`. Al confirmar el pedido queda `ENTREGADO` (finalizado) y la casilla bloqueada.
  - `PagoFormModal.tsx`: registro de pagos parciales/adicionales desde el detalle del pedido (`SENA`, `PARCIAL`, `SALDO`, `TOTAL`; `EFECTIVO` o `TRANSFERENCIA`), mostrando saldo pendiente actual y bloqueando montos superiores al saldo pendiente cuando el total está definido; si se registra `SENA` o `TOTAL` en un pedido `SOLICITADO`, lo promueve automáticamente a `PENDIENTE_IMPRESION`.
  - `ExceptionConfirmModal.tsx`: diálogo de confirmación claro para advertencias `422` devueltas por el backend en `PedidoFormView` o flujos de excepción (`excepcionSena`, `excepcionPlazo`, `excepcionEntrega`), con campo opcional para justificación (`notasExcepcion`).
  - `PedidosView.tsx` + `PedidosView.css`: barra de vistas rápidas (`Todos`, `Solicitados`, `Por imprimir`, `Con saldo pendiente`, `Entregas de la semana`, `Atrasados`), filtros estructurados, listado ancho completo con columnas separadas `Seña` y `Total`, columna `Entregado` con casilla y botones limpios por fila (`Ver`, `Cambiar estado`, `Editar`), más panel de detalle expandible (casilla `Entregado`, `Cambiar estado`, `Editar`, `Eliminar`, KPIs, productos con estado independiente e historial de pagos con `+ Registrar pago` y `Anular`).
- `elsistema/frontend/src/features/trabajos/`:
  - `types.ts`: `TrabajoImpresion`, `ActualizarTrabajoImpresionRequest`.
  - `trabajosApi.ts`: `listarTrabajos(filters?, signal?)`, `obtenerTrabajo(id, signal?)`, `actualizarTrabajo(id, payload)`.
  - `TrabajoTechModal.tsx`: modal para editar parámetros técnicos opcionales (`tipoFilamento`, `cantidadFilamentoG`, `horasImpresion`, `resultadoBitacora`, `notasTecnicas`, `urlFotoResultado`) o confirmar retorno a `PENDIENTE` con nota técnica opcional.
  - `TrabajosView.tsx` + `TrabajosView.css`: cola ordenada por `fechaEstimada`, filtros por búsqueda y estado (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`), detalle expandible con acciones rápidas (`Iniciar impresión`, `Marcar impreso`, `Volver a pendiente`), edición técnica y sección en vivo de la bitácora del modelo (`obtenerBitacoraModelo`) cuando el trabajo tiene `modeloId`.

### 3. Integración en `AppShell.tsx`
- Conectar `<PedidosView />` (`activeModule === 'pedidos'`) y `<TrabajosView />` (`activeModule === 'trabajos'`), manteniendo únicamente los placeholders de `reportes` (`C-09`) y `migracion` (`C-10`).

## Risks / Trade-offs

- **[Modales sobre la vista dedicada (`PedidoFormView` → `ClientePickerModal` → `ClienteFormModal`)]** → Al pasar el formulario de pedido a una página dedicada se evita anidar el formulario dentro de un modal; únicamente cuando el usuario abre `+ Nuevo cliente` desde `ClientePickerModal` se cierra el picker antes de abrir `ClienteFormModal` y se vincula el cliente creado al volver.
- **[Validación HTTP `422` en cadenas de excepciones]** → Un pedido nuevo puede requerir confirmar tanto `excepcionSena` como `excepcionPlazo` secuencialmente si ambas reglas disparan `422`; `PedidoFormView` acumulará los flags confirmados en el intento en curso para que la segunda confirmación envíe ambos flags sin perder el primero.
