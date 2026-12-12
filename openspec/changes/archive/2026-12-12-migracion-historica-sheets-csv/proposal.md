# Proposal — `migracion-historica-sheets-csv` (`C-10`)

## Why

SpiroSystem necesitaba incorporar los pedidos históricos de la planilla operativa de Spiro (`PEDIDOS.xlsx`) y la biblioteca inicial de diseños (`Para Imprimir/`) en la base PostgreSQL de Neon sin perder trazabilidad de pagos, estados ni excepciones.

Por definición del operador, la migración histórica se realiza **una sola vez** cargando los datos directamente en Neon: los nuevos pedidos se registran directamente desde el módulo de Pedidos de la aplicación, por lo que no se justifica mantener una pantalla ni un endpoint permanente de importación CSV.

## What Changes

- **Migración histórica directa a PostgreSQL en Neon (`holy-base-93467426`)** en una única transacción verificada:
  - **Clientes (`44` registros)**: unificación confirmada (`Tita` + `Tía Tita` → `Tía Tita`; `Cintia` + `cinthia` → `Cinthia`), separación explícita (`Ceci` vs `Cecilia Flores`; `Guada` vs `Guada Mendes`), todos cargados en `nombre_completo` con `whatsapp`, `instagram` y `apodo` vacíos para completar luego desde la app.
  - **Biblioteca de Modelos (`61` registros — Opción A)**: alta de diseños limpios verificados contra `Para Imprimir` y `Para Imprimir/ya impreso` con su `ruta_archivo_local` real (`C:\Users\Usuario\Desktop\espiro\para imprimir\...`), sin `.gcode` ni versiones repetidas.
  - **Pedidos (`69`), productos (`83`), trabajos de impresión (`67`) y pagos (`86`)**:
    - Ignorada toda la sección gris lateral del Excel (gastos/insumos, efectivo en mano, tareas pendientes y lista de prioridad) y filas vacías (`#70`–`#71`).
    - Filas en bordó oscuro y `#65 Ema Calderón` (seña devuelta) cargados como `CANCELADO`.
    - `#43` y `#61 Julio`, `#31 Jorgito` y `#50 Luna` marcados como `ENTREGADO` y saldados.
    - Pedidos activos restantes (`#63 Delfi`, `#66 Cinthia`, `#68 Martin`, `#69 Tío Mario`) preservados con su estado y saldo/cotización real.
- **Sin cambios de código en `elsistema/backend/` ni `elsistema/frontend/`** ni cambios de esquema Flyway.

## Capabilities

### New Capabilities
<!-- Migración ejecutada como operación única directa en Neon; no se agregan endpoints ni vistas permanentes en la aplicación. -->

### Modified Capabilities
<!-- No se modifican requerimientos de los módulos existentes. -->

## Impact

- **Neon PostgreSQL (`holy-base-93467426`)**: población histórica inicial verificada en `clientes` (44), `modelos` (61), `pedidos` (69), `pedido_productos` (83), `trabajos_impresion` (67) y `pagos_pedido` (86), con integridad exacta entre `pedidos.monto_pagado` y `SUM(pagos_pedido.monto)` y secuencias `IDENTITY` sincronizadas.
- **Código de aplicación (`elsistema/`)**: sin modificaciones.
