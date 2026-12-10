# SpiroSystem — Design System

Mode: system-and-mockups
Revision: 1
Approval: approved (2026-12-10, by user)

## Propósito

Base visual portable de **SpiroSystem**, la aplicación web interna para gestionar clientes, pedidos multi-producto, pagos/señas, biblioteca de modelos 3D, bitácora técnica de impresiones y reportes operativos de **Spiro**.

Bajo la política `system-and-mockups`, este sistema aprobado se reutiliza como base única para el diseño de mockups previos a cada cambio visual (`design-mockups`) y para la implementación en React + TypeScript + Vite.

## Fuentes utilizadas

- Activos gráficos oficiales de **Spiro** incorporados en `design-system/assets/` (`#4C182E` bordó y `#F0BB31` dorado).
- [discovery/discovery.md](file:///c:/Users/Usuario/Desktop/SpiroSystem/discovery/discovery.md) (flujos reales del operador, exclusiones y reglas con excepciones).
- [knowledge-base/](file:///c:/Users/Usuario/Desktop/SpiroSystem/knowledge-base/README.md) (entidades, estados reales sin estado `FALLIDO`, vistas rápidas y bitácora técnica).

## Inventario de archivos

- [README.md](file:///c:/Users/Usuario/Desktop/SpiroSystem/design-system/README.md) — Política visual, revisión, estado de aprobación e instrucciones de mantenimiento.
- [brand.md](file:///c:/Users/Usuario/Desktop/SpiroSystem/design-system/brand.md) — Identidad oficial, paleta `#4C182E` + `#F0BB31`, tipografía, botones táctiles e iconografía SVG sin emojis.
- [brand.js](file:///c:/Users/Usuario/Desktop/SpiroSystem/design-system/brand.js) — Constantes de marca y binding automático para `[data-brand-name]` en vistas locales.
- [tokens.css](file:///c:/Users/Usuario/Desktop/SpiroSystem/design-system/tokens.css) — Tokens CSS (colores oficiales, tipografía, espaciado, radios, sombras táctiles, foco y motion).
- [components.html](file:///c:/Users/Usuario/Desktop/SpiroSystem/design-system/components.html) — Catálogo interactivo de componentes y estados reales de Spiro.
- [assets/](file:///c:/Users/Usuario/Desktop/SpiroSystem/design-system/assets) — Logos oficiales (`logo-wordmark-dark.jpg`, `logo-wordmark-gold.jpg`, `logo-icon-dark.jpg`, `logo-icon-gold.jpg`, `pattern-gold.jpg`, `logo.svg`).
- [previews/](file:///c:/Users/Usuario/Desktop/SpiroSystem/design-system/previews) — Capturas renderizadas en desktop (`1440x900`) y mobile (`390x844`).

## Decisiones abiertas `(TBD)`

1. **Versión SVG vectorial del logo `(TBD)`**: hoy se utilizan los JPG oficiales provistos en alta calidad; si más adelante exportás el SVG vectorial puro, podés reemplazar el contenido de `assets/logo.svg` sin cambiar ninguna pantalla.
2. **Tagline de interfaz `(TBD)`**: `Taller de Impresión 3D` en [brand.js](file:///c:/Users/Usuario/Desktop/SpiroSystem/design-system/brand.js) puede ajustarse libremente.
3. **Tema oscuro `(TBD)`**: v1 define modo claro diurno cálido; un eventual modo oscuro se evaluaría en una revisión posterior.

## Cómo reemplazar marca o tokens sin romper mockups

1. **Cambiar logo**: actualizar los archivos en `design-system/assets/` conservando sus nombres de archivo.
2. **Cambiar nombre o tagline**: editar `BRAND.name`, `BRAND.appName` y `BRAND.tagline` en `design-system/brand.js` (todos los HTML con `[data-brand-name]` y `[data-brand-app-name]` se actualizan automáticamente).
3. **Ajustar colores, radios o tipografía**: editar únicamente las variables CSS en `design-system/tokens.css`.
4. **Control de revisiones**: cualquier modificación en tokens o activos compartidos debe incrementar `Revision:` en este archivo, restablecer `Approval: pending` (y `visual_design.status: pending` en `.active-orchestrator-state.json`) y volver a revisar `components.html` y mockups afectados.
