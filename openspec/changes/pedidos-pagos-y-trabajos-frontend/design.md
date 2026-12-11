# Design — `pedidos-pagos-y-trabajos-frontend` (`C-08`)

## Context

Los contratos REST de Pedidos (`C-04`), Pagos (`C-05`), Trabajos de Impresión y Bitácora (`C-06`) están operativos y probados en `elsistema/backend/`, y `C-07` dejó implementados los componentes compartidos (`ModalDialog`, `ConfirmDeleteModal`, `StatusBadge`, `Icons`, `useToast`, `ui-primitives.css`) junto con los modales reutilizables `ClienteFormModal` y `ModeloFormModal`.

## Design Stage (`system-and-mockups`)

- **Decision**: `yes` (requerido por política `Mode: system-and-mockups` en `design-system/README.md`).
- **Approval**: `pending` (el usuario debe revisar y aprobar el mockup interactivo antes de iniciar `/opsx:apply`).
- **Mockup de referencia**: [mockups/pedidos-y-trabajos.html](./mockups/pedidos-y-trabajos.html)
- **Lineamientos visuales aplicados**:
  - Paleta oficial de `design-system/tokens.css` (`#4C182E` / `#F0BB31`, superficies cálidas, carbón `#22161B`) y badges oficiales: `Solicitado` / `Excepción aplicada` en amarillo translúcido (`--status-warn-*`), `Pendiente de impresión` / `Imprimiendo` en violeta (`--status-info-*`), `Realizado` / `Entregado` / `Impreso` en verde (`--status-ok-*`), y `Cancelado` / `Problema detectado` en rojo (`--status-danger-*`).
  - Lenguaje cotidiano claro sin jerga interna ni prefijos HTTP (`422`, `409`, `baja lógica`, `RN-PE-*`).
  - Maestro-detalle interactivo en ancho completo por defecto con transición simétrica de apertura y cierre (`220ms`), y todos los formularios/acciones destructivas/confirmaciones de excepción dentro de modales centrados con animación simétrica (`ModalDialog`).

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
  - `PedidoFormModal.tsx`: borrador aislado con cálculo de `fechaEstimada` (`fechaBase + 14 días` editable cuando se crea), editor de múltiples ítems (`descripcionProducto`, `cantidad`, `precioUnitario` opcional o `A cotizar`, `modeloId` opcional), seña inicial + medio de pago opcionales, y orquestación de `ExceptionConfirmModal` si el backend devuelve `ApiError` con `confirmationField`.
  - `PagoFormModal.tsx`: registro de pagos individuales sobre un pedido (`SENA`, `PARCIAL`, `SALDO`, `TOTAL`; `EFECTIVO` o `TRANSFERENCIA`).
  - `ExceptionConfirmModal.tsx`: diálogo de confirmación claro para advertencias de seña menor al 50%, fecha fuera de 7–30 días o entrega con saldo pendiente, con campo opcional para justificación (`notasExcepcion`).
  - `PedidosView.tsx` + `PedidosView.css`: barra de vistas rápidas (`Todos`, `Solicitados`, `Por imprimir`, `Con saldo pendiente`, `Entregas de la semana`, `Atrasados`), filtros estructurados, listado ancho completo con columnas separadas `Seña` y `Total`, panel de detalle expandible (KPIs, ítems con selector/botón de avance de estado, tabla de pagos con `+ Registrar pago` / `Anular`, botones `Editar`, `Entregar`, `Cancelar pedido` y `Eliminar`).
- `elsistema/frontend/src/features/trabajos/`:
  - `types.ts`: `TrabajoImpresion`, `ActualizarTrabajoImpresionRequest`.
  - `trabajosApi.ts`: `listarTrabajos(filters?, signal?)`, `obtenerTrabajo(id, signal?)`, `actualizarTrabajo(id, payload)`.
  - `TrabajoTechModal.tsx`: modal para editar parámetros técnicos opcionales (`tipoFilamento`, `cantidadFilamentoG`, `horasImpresion`, `resultadoBitacora`, `notasTecnicas`, `urlFotoResultado`) o confirmar retorno a `PENDIENTE` con nota técnica opcional.
  - `TrabajosView.tsx` + `TrabajosView.css`: cola ordenada por `fechaEstimada`, filtros por búsqueda y estado (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`), detalle expandible con acciones rápidas (`Iniciar impresión`, `Marcar impreso`, `Volver a pendiente`), edición técnica y sección en vivo de la bitácora del modelo (`obtenerBitacoraModelo`) cuando el trabajo tiene `modeloId`.

### 3. Integración en `AppShell.tsx`
- Conectar `<PedidosView />` (`activeModule === 'pedidos'`) y `<TrabajosView />` (`activeModule === 'trabajos'`), manteniendo únicamente los placeholders de `reportes` (`C-09`) y `migracion` (`C-10`).

## Risks / Trade-offs

- **[Modales apilados (`PedidoFormModal` → `ClientePickerModal` → `ClienteFormModal` / `ExceptionConfirmModal`)]** → Al abrir un modal secundario encima de `PedidoFormModal`, las teclas `Escape` deben cerrar solo el modal superior; en React controlaremos la apertura secuencial o el listener `Escape` sobre el modal de mayor prioridad/capa (`z-index` o cerrando temporalmente el picker al abrir el form hijo y restaurando el foco).
- **[Validación HTTP `422` en cadenas de excepciones]** → Un pedido nuevo puede requerir confirmar tanto `excepcionSena` como `excepcionPlazo` secuencialmente si ambas reglas disparan `422`; `PedidoFormModal` acumulará los flags confirmados en el intento en curso para que la segunda confirmación envíe ambos flags sin perder el primero.
