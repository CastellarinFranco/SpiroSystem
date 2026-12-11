# Proposal — `clientes-y-modelos-frontend` (`C-07`)

## Why

Con las APIs REST de Clientes (`C-02`), Modelos (`C-03`), Pedidos (`C-04`) y Bitácora Técnica (`C-06`) ya implementadas, el operador necesita gestionar clientes y la biblioteca de modelos 3D con su bitácora directamente desde la SPA React (`US-002` a `US-005`), reemplazando Miro y las planillas dispersas. Este cambio inaugura la Fase 4 operativa respetando el sistema de diseño aprobado de Spiro (`system-and-mockups`) y ofreciendo una interfaz cotidiana sin jerga técnica en los textos visibles.

## What Changes

- Implementar el módulo `features/clientes/` conectado a `/api/v1/clientes` y `/api/v1/pedidos?clienteId={id}`:
  - Panel de filtros estructurado (búsqueda por nombre/apodo, filtro específico por WhatsApp, filtro específico por Instagram, canal de contacto y ordenamiento con botón `Limpiar filtros`).
  - Listado maestro en ancho completo por defecto que se divide en maestro-detalle al seleccionar un cliente, mostrando el panel lateral con KPIs e historial de pedidos y botón para cerrar el detalle y volver a ancho completo.
  - Creación (`Nuevo cliente`), edición (`Editar` desde la fila o desde el panel de detalle) y eliminación (`Eliminar`) mediante modales emergentes centrados (`Guardar cambios` / `Cancelar`), sin guardar modificaciones hasta confirmar y mostrando errores legibles sin códigos HTTP ni jerga interna.
- Implementar el módulo `features/modelos/` conectado a `/api/v1/modelos` y `/api/v1/modelos/{id}/bitacora`:
  - Panel de filtros por nombre/notas, categoría y recursos disponibles (`enlace de origen`, `carpeta de Drive`, `archivo local`), con botón `Limpiar filtros`.
  - Catálogo en ancho completo por defecto que se expande a maestro-detalle al seleccionar un modelo, con enlaces clicables (`target="_blank" rel="noopener noreferrer"`), botón `Copiar ruta` al portapapeles para `rutaArchivoLocal` en fuente monoespaciada y bitácora técnica filtrable (`Todos`, `BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`).
  - Creación (`Nuevo modelo`), edición (`Editar`) y eliminación (`Eliminar`) en modales emergentes centrados (`Guardar cambios` / `Cancelar`).
- Integrar las pestañas `Clientes` y `Modelos` dentro de `AppShell.tsx` junto con componentes UI compartidos reutilizables (`StatusBadge`, `ModalDialog`, `ConfirmDeleteModal` e íconos SVG sin emojis) para su aprovechamiento posterior en `C-08`.

## Capabilities

### New Capabilities
- `clientes-y-modelos-ui`: Interfaz operativa React + TypeScript para el listado filtrable de clientes (con detalle expandible, edición en modal y eliminación protegida) y la biblioteca de modelos 3D (con enlaces externos, copia de ruta local, detalle expandible y bitácora técnica filtrable).

### Modified Capabilities
<!-- No se modifican requerimientos de frontend-app-shell ni de las APIs backend existentes. -->

## Impact

- **Frontend (`elsistema/frontend/src/`)**: nuevos módulos `features/clientes/`, `features/modelos/`, componentes compartidos en `shared/components/`, integración en `shared/layout/AppShell.tsx` y tests con Vitest / Testing Library.
- **Diseño (`openspec/changes/clientes-y-modelos-frontend/mockups/`)**: mockup HTML interactivo (`clientes-y-modelos.html`) requerido por la política `system-and-mockups` para aprobación antes de implementar.
- **Backend / Base de datos**: sin cambios (consume directamente los endpoints ya verificados en `C-02`, `C-03`, `C-04` y `C-06`).
