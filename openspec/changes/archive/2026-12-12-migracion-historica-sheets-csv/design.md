# Design — `migracion-historica-sheets-csv` (`C-10`)

## Context

`C-01` a `C-09` completaron el sistema operativo y de reportes. Para `C-10`, tras revisar el mockup inicial y validar el flujo real de trabajo con el operador, se definió realizar la carga histórica **una sola vez directamente contra PostgreSQL en Neon** a partir de `PEDIDOS.xlsx` y la carpeta de modelos `Para Imprimir`, sin agregar endpoints ni vistas de migración en la app.

## Design Stage (`system-and-mockups`)

- **Decision**: `no (migración única directa a Neon sin UI ni API web)`
- **Approval**: `approved` (criterio de consolidación de clientes, estados históricos y catálogo Opción A confirmados explícitamente por el usuario).

## Goals / Non-Goals

**Goals:**
- Migrar los pedidos históricos del bloque operativo principal (columnas `A..L`) de `PEDIDOS.xlsx`, ignorando las notas grises (`N..X`) y filas vacías.
- Poblar `clientes` poniendo todos los nombres/apodos en `nombre_completo` (`apodo`, `whatsapp` e `instagram` en `NULL`) y aplicando las unificaciones confirmadas.
- Poblar `modelos` (Opción A) con un registro limpio por diseño real existente en `Para Imprimir/`, apuntando a `C:\Users\Usuario\Desktop\espiro\para imprimir\...`.
- Garantizar consistencia exacta entre `pedidos.estado`, `pedido_productos.estado_producto`, `trabajos_impresion.estado` y `SUM(pagos_pedido.monto) == pedidos.monto_pagado`.

**Non-Goals:**
- No agregar controlador ni UI web de importación en `elsistema/backend/` o `elsistema/frontend/`.
- No alterar el esquema Flyway existente (`V1`, `V2`).
- No versionar archivos `.3mf`, `.stl`, `.gcode` ni datos personales de clientes en Git.

## Decisions

### 1. Reglas de mapeo aplicadas en la carga única en Neon
- **Clientes (`44`)**: `Tita` + `Tía Tita` → `Tía Tita`; `cinthia` + `Cintia` → `Cinthia`; `Ceci` y `Cecilia Flores` separados; `Guada` y `Guada Mendes` separados; diferencias de mayúsculas/espacios normalizadas.
- **Cancelados (`10` pedidos + `3` ítems parciales)**: filas con relleno bordó oscuro en Excel y `#65 Ema Calderón` (seña devuelta) cargados con `estado = 'CANCELADO'`, `monto_pagado = 0` y sin pagos ni trabajos activos.
- **Entregados y saldados (`55` pedidos)**: incluye `#31 Jorgito`, `#50 Luna` y ambos pedidos de `Julio` (`#43`, `#61` por `TRANSFERENCIA`).
- **Activos vigentes (`4` pedidos)**: `#63 Delfi` (`REALIZADO`, seña `$8.000`, saldo `$8.000`), `#66 Cinthia` (`PENDIENTE_IMPRESION`, `$11.000`, trabajo `PENDIENTE`), `#68 Martin` y `#69 Tío Mario` (`SOLICITADO`, a cotizar).
- **Modelos (`61`)**: selección curada `.3mf`/`.stl` omitiendo `.gcode`, versiones intermedias obsoletas y fragmentos sueltos.

### 2. Idempotencia y verificación transaccional
- Ejecutado mediante transacción única en Neon con validación previa de tablas vacías (`clientes`/`pedidos`), inserción por joins naturales sin forzar IDs manuales (manteniendo secuencias `IDENTITY` sincronizadas) y auditoría posterior por consultas SQL de conteos, saldos, rankings y consistencia de pagos.
