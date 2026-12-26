# Reglas de Negocio

Cada regla tiene un código único `RN-{DOMINIO}-{NN}` para trazabilidad entre la base de conocimiento, OpenSpec y el código.

## Dominio: Clientes (RN-CL)

- **RN-CL-01 — Identidad mínima flexible**: Todo cliente debe tener al menos `nombre_completo` o `apodo` informado (no se exige DNI ni correo electrónico).
- **RN-CL-02 — Contactos separados y opcionales**: `whatsapp` e `instagram` se almacenan en campos independientes y ambos son opcionales; cuando se informan, deben respetar normalización básica (recorte de espacios; WhatsApp guardado como texto plano sin requerir enlace `wa.me`).
- **RN-CL-03 — Unicidad de contacto en activos**: No pueden existir dos clientes activos distintos con el mismo `whatsapp` ni con el mismo `instagram` (comparación *case-insensitive*).
- **RN-CL-04 — Protección de historial**: Un cliente con pedidos asociados no puede ser eliminado físicamente; solo admite baja lógica cuando no tenga pedidos activos en curso (o conservando sus pedidos históricos).

## Dominio: Pedidos y Pagos (RN-PE)

- **RN-PE-01 — Soporte de pedidos en consulta**: Un pedido puede crearse en estado `SOLICITADO` sin `monto_total` ni `precio_unitario` definidos (casos de presupuesto pendiente), y permanece bloqueado para marcarse como `ENTREGADO` mientras continúe en estado `SOLICITADO` (primero debe pasar a producción en `PENDIENTE_IMPRESION` o `REALIZADO`).
- **RN-PE-02 — Cálculo automático de fecha estimada**: Al registrar la seña (o confirmar inicio de producción si se aplica excepción de seña), el sistema calcula por defecto `fecha_estimada = fecha_base + 14 días` (estático editable en v1).
- **RN-PE-03 — Regla flexible de seña mínima (≥ 50%)**: Antes de pasar un pedido a producción (`PENDIENTE_IMPRESION`), el monto señado/pagado debe ser al menos el `50%` del `monto_total`. Si es menor (ej. familiares o conocidos), el sistema muestra una advertencia y exige marcar `excepcion_sena = TRUE` (con motivo opcional) para continuar.
- **RN-PE-04 — Regla flexible de ventana de entrega (7–30 días)**: La `fecha_estimada` debe ubicarse entre `+7` y `+30` días desde la fecha de seña/confirmación. Si el operador elige una fecha fuera de ese rango (ej. pedido urgente), el sistema advierte y registra `excepcion_plazo = TRUE`.
- **RN-PE-05 — Regla flexible de entrega saldada**: Un pedido no debe marcarse como `ENTREGADO` si `monto_pagado < monto_total` (o si `monto_total` es `NULL`). Si se entrega igualmente por confianza/excepción, el sistema exige confirmar `excepcion_entrega = TRUE`.
- **RN-PE-06 — Consistencia de pagos derivados**: `pedidos.monto_pagado` se recalcula automáticamente como la suma de todos los registros activos en `pagos_pedido` del pedido; si existen pagos activos con distintos medios (`EFECTIVO` y `TRANSFERENCIA`), `pedidos.medio_pago` se marca como `MIXTO`. Al alcanzar `monto_pagado >= monto_total`, se actualiza `fecha_saldado`.
- **RN-PE-07 — Precios manuales**: El `precio_unitario` de cada producto es ingresado manualmente por el operador; `pedidos.monto_total` se calcula por defecto como la suma de `cantidad * precio_unitario` cuando todos los productos tienen precio, permitiendo ajuste manual si hace falta.
- **RN-PE-08 — Avance independiente por producto**: Un pedido puede contener múltiples `pedido_productos` con estados independientes; el estado general del pedido avanza a `REALIZADO` cuando todos sus productos activos no cancelados están en `REALIZADO`.

## Dominio: Biblioteca de Modelos y Bitácora (RN-MO)

- **RN-MO-01 — Campos complementarios opcionales**: Solo `nombre` es obligatorio al registrar un modelo; `categoria`, `url_origen` (MakerWorld/Cults3D), `ruta_archivo_local`, `url_publicidad_drive` y `notas_tecnicas` son opcionales.
- **RN-MO-02 — Bitácora técnica sin pruebas sueltas**: El historial técnico de un modelo se construye a partir de los `trabajos_impresion` realizados sobre `pedido_productos` vinculados a ese modelo (en v1 no existen trabajos sueltos fuera de un pedido ni registro de fallos).
- **RN-MO-03 — Integridad de catálogo**: Un modelo referenciado por al menos un `pedido_producto` activo no puede eliminarse; solo admite baja lógica conservando su historial.

## Dominio: Trabajos de Impresión (RN-TI)

- **RN-TI-01 — Trazabilidad obligatoria al producto**: Todo `trabajo_impresion` pertenece a un `pedido_producto` (no hay trabajos huérfanos ni entidad de impresora asociada).
- **RN-TI-02 — Reimpresión sin estado fallido ni registro de fallos**: No existe estado `FALLIDO` ni resultado `PROBLEMA_DETECTADO` en los trabajos de impresión. Si una impresión debe repetirse, el trabajo y el `pedido_producto` simplemente vuelven a `PENDIENTE` / `PENDIENTE_IMPRESION` para volver a imprimir; la bitácora solo registra `BIEN` o `CON_DETALLES` (opcional).
- **RN-TI-03 — Datos técnicos opcionales al cerrar trabajo**: Parámetros como `tipo_filamento`, `cantidad_filamento_g`, `horas_impresion`, `notas_tecnicas` y `url_foto_resultado` son opcionales para no frenar la operación cuando se desconoce algún dato.

## Dominio: Reglas Globales (RN-GL)

- **RN-GL-01 — Baja lógica universal**: Ninguna operación de la aplicación ejecuta `DELETE` físico en PostgreSQL; toda eliminación establece `activo = FALSE` y `deleted_at = NOW()` (y `estado = 'CANCELADO'` en pedidos/productos cuando corresponda). Las consultas operativas filtran `activo = TRUE` por defecto.
- **RN-GL-02 — Integridad referencial estricta en BD**: Las llaves foráneas mantienen `ON DELETE RESTRICT` como segunda barrera de seguridad.
- **RN-GL-03 — Sin almacenamiento binario**: La aplicación solo persiste URLs y rutas de texto; nunca acepta ni almacena blobs o archivos binarios en servidor ni en Neon.
