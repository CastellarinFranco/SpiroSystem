# Design — `clientes-y-modelos-frontend` (`C-07`)

## Context

`C-02` (`/api/v1/clientes`), `C-03` (`/api/v1/modelos`), `C-04` (`/api/v1/pedidos?clienteId=...`) y `C-06` (`/api/v1/modelos/{id}/bitacora`) ya exponen todos los contratos REST necesarios, y `elsistema/frontend/` cuenta con `AppShell`, `tokens.css` sincronizado con `design-system/tokens.css`, y `apiRequest<T>` + `ApiError` en `shared/api/client.ts`. Ver `proposal.md` para la motivación y `specs/clientes-y-modelos-ui/spec.md` para los requisitos observables.

## Design Stage (`system-and-mockups`)

- **Decision**: `yes` (requerido por política `Mode: system-and-mockups` en `design-system/README.md`).
- **Approval**: `approved` (aprobado por el usuario tras revisar el mockup interactivo).
- **Mockup de referencia**: [mockups/clientes-y-modelos.html](./mockups/clientes-y-modelos.html)
- **Lineamientos visuales aplicados**:
  - Paleta oficial de `design-system/tokens.css`: encabezado `#4C182E` + acento `#F0BB31`, lienzo `#FAF8F6`, tarjetas `#FFFFFF`, texto `#22161B` (nunca `#000000`), y badges de estado oficiales (`Solicitado` amarillo `#F0BB31` translúcido, `Pendiente de impresión` violeta, `Realizado`/`Entregado` verde, `Cancelado` rojo).
  - Cero emojis; íconos SVG limpios (`stroke-width="1.75"`); `font-variant-numeric: tabular-nums` en montos/contadores; `--font-mono` reservada únicamente a rutas locales Windows (`D:\Spiro\...`).
  - Lenguaje cotidiano claro para el operador en toda la interfaz (sin términos internos como `"baja lógica"`, `"liviano/liviana"`, `"sin DNI ni correo"`, `"Alta"`, ni prefijos de estado HTTP como `"Conflicto (409):"`).
  - Maestro-detalle interactivo: listado en 100% de ancho horizontal por defecto; al seleccionar un registro se divide en dos columnas con transición simétrica (`grid-template-columns`, `opacity` y `transform` de `160ms`–`220ms`) tanto al abrir como al cerrar desde el botón `×` para volver a ancho completo.
  - Alta, edición y eliminación en modales emergentes centrados (`ModalDialog` / `ConfirmDeleteModal`, nunca formularios inline permanentes ni `window.confirm`/`window.alert`), con botones explícitos `Guardar cambios` / `Cancelar` que descartan borradores no confirmados, animación simétrica de apertura y cierre (`160ms`–`200ms`) y respeto a `@media (prefers-reduced-motion: reduce)`.

## Goals / Non-Goals

**Goals:**
- Construir `features/clientes/` y `features/modelos/` en TypeScript estricto (`0` `any`) consumiendo exclusivamente `apiRequest<T>` / `ApiError`.
- Extraer componentes compartidos limpios en `shared/components/` (`StatusBadge`, `ModalDialog`, `ConfirmDeleteModal`, `Icons`) para reutilizarlos en `C-08`.
- Cubrir filtros multi-criterio, expansión/colapso de detalle, aislamiento de borrador en modales (`Guardar cambios` vs `Cancelar`), errores `400`/`409`/`404`, estados de carga/vacío y copia al portapapeles con tests en Vitest + Testing Library.

**Non-Goals:**
- No implementar pantallas de creación/edición de Pedidos, Pagos o Cola de Trabajos (`C-08`), Reportes (`C-09`) ni Migración CSV (`C-10`).
- No agregar librerías pesadas de UI ni CSS-in-JS; usar CSS modular alineado a `tokens.css`.
- No modificar archivos del backend (`elsistema/backend/`).

## Decisions

### 1. Arquitectura por feature + componentes compartidos reutilizables
- `elsistema/frontend/src/shared/components/`:
  - `StatusBadge.tsx` + `StatusBadge.css`: mapea `EstadoPedido`, `EstadoTrabajo` y `ResultadoBitacora` a `.spiro-badge--warn|--info|--ok|--danger|--neutral` con etiquetas legibles en español (`Solicitado`, `Pendiente de impresión`, `Realizado`, `Entregado`, `Cancelado`, `Bien`, `Con detalles`, `Problema detectado`).
  - `ModalDialog.tsx` + `ModalDialog.css`: diálogo modal accesible centrado con backdrop translúcido, cierre por `Escape`, botón `×` o clic fuera del panel, preservando el borrador sin persistir hasta envío explícito.
  - `ConfirmDeleteModal.tsx`: especialización sobre `ModalDialog` para confirmar `Eliminar` con mensaje humano limpio y alerta inline ante conflictos `409`.
  - `Icons.tsx`: íconos SVG mínimos (agregar, buscar, filtrar, editar, cerrar, eliminar, enlace externo, copiar).
- `elsistema/frontend/src/features/clientes/`:
  - `types.ts`: `ClienteResumen`, `ClienteDetalle`, `ClienteRequest`, `PedidoResumenCliente`, `ClienteFiltros`, `ClienteOrden`.
  - `clientesApi.ts`: `listarClientes(q?)`, `obtenerCliente(id)`, `crearCliente(payload)`, `actualizarCliente(id, payload)`, `eliminarCliente(id)`, `listarPedidosPorCliente(clienteId)`.
  - `ClientesView.tsx` + `ClientesView.css` + `ClienteFormModal.tsx`: panel de filtros (`nombre/apodo`, `whatsapp`, `instagram`, `canal de contacto`, `ordenar por` + `Limpiar filtros`), tabla en ancho completo por defecto que se contrae al abrir el panel de detalle al seleccionar una fila, y modal emergente reutilizable `ClienteFormModal` (exportado para su reutilización directa en `C-08` al crear un cliente nuevo desde un pedido) para `Nuevo cliente` / `Editar cliente` con botones `Cancelar` y `Guardar cambios`.
- `elsistema/frontend/src/features/modelos/`:
  - `types.ts`: `Modelo`, `ModeloRequest`, `ResultadoBitacora`, `BitacoraModeloEntry`, `ModeloRecursoFiltro`.
  - `modelosApi.ts`: `listarModelos(q?, categoria?)`, `obtenerModelo(id)`, `crearModelo(payload)`, `actualizarModelo(id, payload)`, `eliminarModelo(id)`, `obtenerBitacoraModelo(id, resultado?)`.
  - `ModelosView.tsx` + `ModelosView.css` + `ModeloFormModal.tsx`: panel de filtros (`nombre/notas`, `categoría`, `recursos`), lista en ancho completo por defecto expandible a detalle al seleccionar, enlaces clicables, acción `Copiar ruta` con fallback seguro si `navigator.clipboard` no está disponible, modal emergente reutilizable `ModeloFormModal` (`Guardar cambios` / `Cancelar`) y panel de bitácora con filtros `Todos | BIEN | CON_DETALLES | PROBLEMA_DETECTADO`.

### 2. Filtrado multi-criterio sobre el contrato existente de backend
- `GET /api/v1/clientes` expone `q` y devuelve `ClienteResumenResponse` (`id`, `nombreCompleto`, `apodo`, `whatsapp`, `instagram`, `createdAt`).
- Para soportar los filtros solicitados (`Nombre o apodo`, `WhatsApp`, `Instagram`, `Canal de contacto`, `Orden`) sin modificar `elsistema/backend/`, `ClientesView` obtiene los clientes activos y aplica filtrado y ordenamiento determinístico en memoria sobre esos campos (adecuado para la escala del taller, ~70–500 clientes, manteniendo respuesta instantánea al tipear). En `ModelosView`, la búsqueda textual `q` y `categoria` se envían al backend y el filtro por recurso (`origen`/`drive`/`ruta`) refina en memoria la lista devuelta.

### 3. Integración dentro de `AppShell.tsx`
- Conservar la navegación por pestañas y el monitoreo de salud de `AppShell.tsx` (`C-01`), reemplazando únicamente el panel placeholder cuando `activeModule === 'clientes'` (`<ClientesView />`) o `activeModule === 'modelos'` (`<ModelosView />`).
- Mantener los placeholders actuales para `pedidos`, `trabajos`, `reportes` y `migracion` hasta `C-08`, `C-09` y `C-10` para no romper los tests ni el alcance de `C-07`.

### 4. Manejo de errores HTTP, validación y modales sin mutación prematura
- Los formularios dentro de `ClienteFormModal` y `ModeloFormModal` trabajan exclusivamente con estado local de borrador inicializado al abrir el modal; cancelar o cerrar descarta los cambios sin tocar el estado del listado ni disparar llamadas `POST`/`PUT`.
- Validación rápida antes de enviar (nombre completo o apodo en Clientes; `nombre` y URLs `http://`/`https://` cuando se informan en Modelos) + captura de `ApiError` (`400` `details`, `409` `message`) mostrada con lenguaje natural dentro del modal activo sin cerrarlo.
- Cancelación de requests en vuelo mediante `AbortController` ante cambios de búsqueda o desmontaje.

## Risks / Trade-offs

- **[Categorías de modelos dinámicas vs lista fija]** → Al cargar sin filtro de categoría se derivan las opciones únicas ordenadas alfabéticamente desde los modelos activos cargados; si hay filtro de categoría activo se preserva la lista conocida en estado para poder cambiar de categoría sin perder opciones.
- **[`navigator.clipboard` en entornos HTTP o jsdom]** → Se envuelve el copiado en helper seguro con chequeo de disponibilidad (`navigator.clipboard?.writeText`) para funcionar en tests y navegadores sin fallar silenciosamente.
- **[`<dialog>` nativo en jsdom durante tests]** → `HTMLDialogElement.prototype.showModal` / `close` no siempre está implementado en `jsdom`; `ModalDialog` debe soportarse con fallback limpio (o `role="dialog"` + `aria-modal="true"`) y los tests deben cubrir apertura/cierre de forma portable en Vitest + Testing Library.
