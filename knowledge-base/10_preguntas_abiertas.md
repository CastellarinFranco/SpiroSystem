# Preguntas Abiertas

## Inconsistencias detectadas (resueltas entre PDF universitario y operación real)

### IN-01 — Identificación de clientes
**PDF dice**: `DNI` obligatorio como clave primaria + `correo` único.
**Operación real dice**: No se pide DNI ni correo; se trabaja por nombre o apodo + WhatsApp o Instagram opcionales.
**Impacto**: Bloquearía la carga rápida diaria y la migración de ~70 clientes históricos sin DNI.
**Resolución aplicada**: PK autogenerada (`id`), identidad mínima (`nombre_completo` o `apodo`) y campos separados/opcionales `whatsapp` e `instagram` con índices únicos parciales.

### IN-02 — Reglas `CHECK` estrictas en SQL vs. excepciones reales
**PDF dice**: `CHECK` rígidos en PostgreSQL para seña ≥ 50%, plazo 7–30 días y entrega saldada.
**Operación real dice**: Existen pedidos familiares/conocidos sin seña, entregas de confianza y pedidos iniciales en consulta (`PONER PRECIO`).
**Impacto**: Imposibilidad de registrar pedidos reales o migrar el histórico de Sheets.
**Resolución aplicada**: `monto_total` nullable en estado `SOLICITADO` y validaciones flexibles en `PedidoService` con advertencia + banderas `excepcion_*`.

### IN-03 — Entidad Impresoras y estado en tiempo real
**PDF dice**: Tabla `IMPRESORAS` con marca, modelo, horas de uso, consumo y estado `Disponible/Ocupada`.
**Operación real dice**: Se usa una única Creality Ender 3 V3 SE usada; el operador no necesita trackear la máquina.
**Impacto**: Complejidad innecesaria al cargar cada trabajo de impresión.
**Resolución aplicada**: Entidad `IMPRESORAS` eliminada definitivamente del modelo (`DD-07`).

### IN-04 — Medio de pago y seguimiento independiente por producto
**PDF dice**: No modela `medio_pago` y trata los estados del pedido de manera rígida.
**Operación real dice**: En Google Sheets se registra `Efectivo` / `Transferencia` y un mismo pedido tiene productos en distintos estados.
**Impacto**: Pérdida de información financiera y bloqueo al avanzar productos por separado.
**Resolución aplicada**: Tabla `pagos_pedido` con `medio_pago` + columna `estado_producto` en `pedido_productos`.

---

## Preguntas abiertas (resueltas en v1.0)

| Prioridad | Pregunta | Estado / Resolución | Decisor |
|---|---|---|---|
| Alta | ¿Cómo consolidar los apodos repetidos o ambiguos de la planilla CSV (ej. variantes de un mismo apodo o etiquetas familiares) durante la carga inicial? | Resuelto en la migración histórica única `C-10` | Operador |
| Media | ¿El formato exacto del número de pedido en la interfaz mantiene enteros correlativos (`1, 2, ... 70`) o prefijo visual (`#00070`)? | Resuelto: numeración correlativa `#N` implementada en Pedidos | Operador (Franco) |
| Baja | ¿Querés configurar un *shortcut* o carpeta base única en el frontend para construir rutas locales relativas de `.stl`/`.gcode`? | Resuelto: rutas locales como texto plano copiable implementadas en Modelos (sin prefijo fijo) | Operador (Franco) |
