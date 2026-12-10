# Flujos Principales

## Flujo 1: Alta de pedido y cálculo automático de fecha estimada

**Disparador**: El operador recibe un pedido o consulta de un cliente.
**Actor**: Operador (Franco).

**Pasos**:
1. El operador selecciona un cliente existente o crea uno nuevo en línea (nombre o apodo + WhatsApp/Instagram opcionales).
2. Agrega uno o más productos (`modelo_id` opcional, descripción, cantidad, `precio_unitario` opcional si aún es consulta y `ruta_archivo_ajustado` opcional).
3. Si el cliente deja seña, registra el pago (`tipo: SENA`, `monto`, `medio_pago: EFECTIVO | TRANSFERENCIA`).
4. El backend valida `monto_sena >= 50% * monto_total` y calcula `fecha_estimada = fecha_senado + 14 días`. Si el operador modifica la fecha fuera de 7–30 días o deja seña menor al 50%, la API devuelve advertencia explícita (`requiresExceptionConfirmation`) salvo que se envíe `excepcion_sena=true` / `excepcion_plazo=true`.
5. Al confirmar, la transacción guarda el pedido, sus productos y el pago inicial en Neon.

**Diagrama de secuencia**:
```
Operador → React UI → POST /api/v1/pedidos → PedidoService → Neon PostgreSQL
                           ← 422 (aviso excepción) o 201 Created ←
```

**Casos de error**:
- Falta confirmar excepción cuando seña < 50% o plazo fuera de 7–30 días → HTTP 422 con detalle de regla para que el UI pida confirmación con checkbox.
- `numero_pedido` duplicado → HTTP 409 Conflict.

---

## Flujo 2: Ejecución de trabajo de impresión y consulta de bitácora

**Disparador**: El operador va a laminar/imprimir un producto pendiente.
**Actor**: Operador (Franco).

**Pasos**:
1. El operador abre el producto pendiente y consulta el panel de **Bitácora del modelo** (si el producto está vinculado a un modelo), revisando impresiones previas (`BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`), links de MakerWorld/Drive y notas técnicas.
2. Inicia un trabajo (`POST /api/v1/trabajos-impresion`), pasando `pedido_producto_id` y opcionalmente `tipo_filamento`, `cantidad_filamento_g` y `horas_impresion`. El producto pasa a `IMPRIMIENDO`.
3. Al finalizar:
   - **Éxito**: marca trabajo `IMPRESO` (`resultado_bitacora: BIEN | CON_DETALLES`, notas opcionales). El producto pasa a `REALIZADO`; si todos los productos activos del pedido están en `REALIZADO`, el pedido pasa a `REALIZADO`.
   - **Problema al imprimir**: vuelve el trabajo a `PENDIENTE` (y el producto a `PENDIENTE_IMPRESION`) para reintentar, guardando opcionalmente `resultado_bitacora: PROBLEMA_DETECTADO` y `notas_tecnicas` en la bitácora del modelo (sin crear estado `FALLIDO`).

**Diagrama de secuencia**:
```
Operador → React UI → GET /api/v1/modelos/{id}/bitacora → Neon (consulta historial)
Operador → React UI → PATCH /api/v1/trabajos-impresion/{id} (PENDIENTE + nota) → Neon
                           (Guarda nota técnica opcional y deja producto PENDIENTE_IMPRESION)
```

**Casos de error**:
- Intentar crear un trabajo sobre un producto `CANCELADO` o de un pedido inactivo → HTTP 400 Bad Request.

---

## Flujo 3: Registro de saldo pendiente y entrega del pedido

**Disparador**: El cliente paga el resto o retira el pedido.
**Actor**: Operador (Franco).

**Pasos**:
1. En el detalle del pedido, el operador registra un pago (`POST /api/v1/pedidos/{id}/pagos`) indicando monto y `medio_pago` (`EFECTIVO` o `TRANSFERENCIA`).
2. `PagoService` recalcula `monto_pagado` sumando los pagos activos, actualiza `medio_pago` consolidado (`MIXTO` si combina efectivo y transferencia) y setea `fecha_saldado` si `monto_pagado >= monto_total`.
3. Al presionar "Marcar como Entregado" (`PATCH /api/v1/pedidos/{id}/entregar`):
   - Si `monto_total` es `NULL` o `monto_pagado < monto_total`, el backend solicita confirmación de `excepcion_entrega = true` (con nota opcional).
   - Al confirmarse, cambia el estado a `ENTREGADO` y guarda `fecha_entregado`.

**Casos de error**:
- Monto de pago ≤ 0 o pedido `CANCELADO` → HTTP 400 Bad Request.

---

## Flujo 4: Baja lógica segura de entidades

**Disparador**: El operador necesita dar de baja un cliente, modelo, pedido o pago erróneo.
**Actor**: Operador (Franco).

**Pasos**:
1. El operador selecciona "Dar de baja" / "Anular" desde el UI.
2. El backend verifica reglas de negocio (ej. si el cliente tiene pedidos en curso no finalizados ni cancelados, exige resolverlos o confirmarlo).
3. En lugar de ejecutar `DELETE`, el servicio actualiza `activo = FALSE`, `deleted_at = Instant.now()` (y en pedidos `estado = CANCELADO`). Si se anula un pago, recalcula `monto_pagado` y `fecha_saldado` del pedido padre.

**Casos de error**:
- Registro ya inactivo → operación idempotente o HTTP 404/409 controlado.

---

## Flujo 5: Migración idempotente de pedidos históricos desde Google Sheets

**Disparador**: Puesta en marcha inicial con los ~70 pedidos históricos.
**Actor**: Operador (Franco).

**Pasos**:
1. El operador exporta la planilla actual de Google Sheets a CSV.
2. Ejecuta una vista previa (*dry-run*) contra `/api/v1/migracion/pedidos-csv?dryRun=true`: el parser agrupa filas por `numero_pedido`, normaliza nombres/apodos de clientes, detecta precios pendientes (`PONER PRECIO` / vacíos) y reporta advertencias sin escribir en Neon.
3. Tras revisar el resumen, confirma la ejecución real (`dryRun=false`) dentro de una transacción única (o por lote idempotente).
4. Los pedidos ya existentes por `numero_pedido` se omiten sin duplicar información, dejando la base lista para operar desde el pedido siguiente.

**Casos de error**:
- Formato de fecha o monto inválido en una fila → el *dry-run* reporta número de línea y valor exacto para corregir el CSV antes de confirmar.
