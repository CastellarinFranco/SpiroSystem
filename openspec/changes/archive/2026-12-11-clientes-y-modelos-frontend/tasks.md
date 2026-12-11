# Tasks — `clientes-y-modelos-frontend` (`C-07`)

## 1. Tipos TypeScript, Servicios API y Componentes UI Compartidos (TDD)

- [x] 1.1 Crear `shared/components/StatusBadge.tsx`, `shared/components/ModalDialog.tsx`, `shared/components/ConfirmDeleteModal.tsx`, `shared/components/Icons.tsx`, los tipos y clientes HTTP estrictos (`features/clientes/types.ts`, `features/clientes/clientesApi.ts`, `features/modelos/types.ts`, `features/modelos/modelosApi.ts`) usando `apiRequest<T>`; verificar con tests Vitest (`clientesApi.test.ts`, `modelosApi.test.ts` y `ModalDialog.test.tsx`) los query params, bodies, cierre por cancelar/Escape y propagación de `ApiError` (`400`/`409`).

## 2. Módulo React de Clientes (`features/clientes/`, TDD)

- [x] 2.1 Implementar `ClientesView.tsx`, `ClientesView.css` y `ClienteFormModal.tsx` siguiendo el mockup aprobado (`mockups/clientes-y-modelos.html`): panel de filtros (`nombre/apodo`, `whatsapp`, `instagram`, `canal de contacto`, `ordenar por`, `Limpiar filtros`), listado en ancho completo por defecto que se expande a maestro-detalle al seleccionar un cliente (con botón cerrar `×`), KPIs e historial de pedidos (`StatusBadge`), modal emergente para `Nuevo cliente` / `Editar cliente` con botones `Guardar cambios` y `Cancelar` (sin mutar estado hasta guardar), confirmación modal para `Eliminar` (manejando `409` por pedidos en curso) y textos naturales sin jerga interna ni códigos HTTP; verificar con `ClientesView.test.tsx` (Testing Library + `userEvent`).

## 3. Módulo React de Biblioteca de Modelos y Bitácora (`features/modelos/`, TDD)

- [x] 3.1 Implementar `ModelosView.tsx`, `ModelosView.css` y `ModeloFormModal.tsx` siguiendo el mockup aprobado: panel de filtros (`nombre/notas`, `categoría`, `recursos`, `Limpiar filtros`), catálogo en ancho completo por defecto expandible a maestro-detalle al seleccionar un modelo (con botón cerrar `×`), enlaces clicables `target="_blank" rel="noopener noreferrer"`, botón `Copiar ruta` al portapapeles para `rutaArchivoLocal`, modal emergente para `Nuevo modelo` / `Editar modelo` (`Guardar cambios` / `Cancelar`), ficha detallada con bitácora técnica cronológica inversa filtrable (`Todos`, `BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`) y confirmación modal de `Eliminar`; verificar con `ModelosView.test.tsx` (Testing Library + `userEvent`).

## 4. Integración en `AppShell` (TDD)

- [x] 4.1 Conectar `<ClientesView />` y `<ModelosView />` en las pestañas `Clientes` y `Modelos` de `elsistema/frontend/src/shared/layout/AppShell.tsx`, manteniendo intacto el monitoreo de salud API y las demás pestañas; verificar actualizando `AppShell.test.tsx`.

## 5. Verificación integral de `C-07`

- [x] 5.1 Ejecutar `npm test -- --run` y `npm run build` en `elsistema/frontend/`, confirmar `0` usos de `any`, `0` emojis y ausencia de jerga técnica en textos visibles de UI, y validar `openspec validate clientes-y-modelos-frontend --strict`.
