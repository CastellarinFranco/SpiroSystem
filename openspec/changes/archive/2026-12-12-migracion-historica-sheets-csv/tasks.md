# Tasks — `migracion-historica-sheets-csv` (`C-10`)

## 1. Análisis y validación de reglas con el operador

- [x] 1.1 Analizar `PEDIDOS.xlsx` (incluyendo formato/colores de fila para distinguir cancelados en bordó y secciones grises auxiliares) y la carpeta `Para Imprimir/`, y validar con el operador el tratamiento de cancelados, consolidación de clientes (`Tía Tita`, `Cinthia`, `Ceci` vs `Cecilia Flores`, `Guada` vs `Guada Mendes`), estado final de `Julio`/`Jorgito`/`Luna` y carga limpia del catálogo de modelos (Opción A).

## 2. Generación y validación del script de migración

- [x] 2.1 Generar la carga SQL transaccional validando existencia física de cada ruta asignada en `modelos.ruta_archivo_local` e invariantes financieros (`SUM(pagos_pedido.monto) == pedidos.monto_pagado`, sin pagos con monto `<= 0`).

## 3. Ejecución en Neon y auditoría de integridad

- [x] 3.1 Ejecutar la migración en una única transacción sobre Neon (`holy-base-93467426`) y verificar conteos (`44` clientes, `61` modelos, `69` pedidos, `83` ítems, `86` pagos, `67` trabajos), `0` desfasajes de pagos, reportes (`Tía Sandra`, `Copas F1`, pendiente `#66 Cinthia`, saldos `#63`/`#66`/`#68`/`#69`) y sincronización de las 6 secuencias `IDENTITY`.
