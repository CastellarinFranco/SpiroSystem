# Visión y Objetivos

## Propósito del sistema

Centralizar la gestión operativa interna de **Spiro** (emprendimiento de fabricación aditiva / impresión 3D) en una aplicación web única que unifique clientes, pedidos, cobros, biblioteca de modelos y bitácora técnica de impresiones.

Actualmente la operación diaria de Spiro se encuentra dispersa entre una planilla de Google Sheets (donde se registran pedidos, señas, medios de pago y notas manuales), un tablero de Miro usado como catálogo visual y carpetas locales con archivos `.stl` y `.gcode`. Esta fragmentación genera errores de seguimiento, pérdida de trazabilidad entre un pedido y los ajustes reales de impresión, y dificultad para consultar qué parámetros funcionaron o fallaron al volver a imprimir un modelo.

## Objetivos por actor

| Actor | Objetivo principal | Objetivos secundarios |
|---|---|---|
| Operador / Administrador (Franco) | Gestionar el ciclo completo de pedidos, cobros, modelos y trabajos de impresión desde un único sistema interno | Consultar la bitácora técnica antes de reimprimir; evitar duplicados de clientes; conservar trazabilidad mediante baja lógica; migrar los ~70 pedidos históricos de Google Sheets |

## Alcance v1.0

- **Gestión de clientes liviana**: alta, edición, búsqueda y baja lógica con ID autogenerado, nombre completo o apodo, y campos separados/opcionales para `whatsapp` (texto plano) e `instagram` (únicos entre clientes activos), sin DNI ni correo electrónico.
- **Gestión de pedidos y productos multi-ítem**: creación de pedidos asociados a un cliente con uno o más productos de avance independiente; soporte para pedidos en consulta inicial sin precio cerrado (`SOLICITADO`); cálculo automático editable de `fecha_estimada` (`fecha_seña + 14 días`); registro de señas/pagos parciales/totales con `medio_pago` (`EFECTIVO` o `TRANSFERENCIA`); estado `CANCELADO`.
- **Reglas comerciales con excepción manual**: advertencias visuales y flags auditables para seña mínima ≥ 50%, ventana de entrega 7–30 días y entrega sin saldo completo, permitiendo excepciones manuales para familiares, conocidos o urgencias.
- **Biblioteca de modelos + bitácora de impresiones**: ficha de modelo con todos los campos complementarios opcionales (URL clicable a MakerWorld/Cults3D, link clicable a carpeta de publicidad en Google Drive, ruta local en PC y notas técnicas permanentes) e historial de resultados (`BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`) alimentado desde los trabajos de impresión.
- **Gestión de trabajos de impresión**: seguimiento por producto de pedido (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`, sin estado `FALLIDO`). Si ocurre un problema al imprimir, el trabajo y el producto permanecen pendientes para reimprimir, guardando opcionalmente la nota (`PROBLEMA_DETECTADO`) en la bitácora.
- **Reportes operativos y comerciales**: clientes frecuentes por rango de fechas, modelos más vendidos históricamente, trabajos/pedidos pendientes de impresión y pedidos con saldo adeudado.
- **Baja lógica universal**: ninguna entidad se elimina físicamente de PostgreSQL; todo registro conserva su historial mediante `activo` y `deleted_at`.
- **Migración inicial**: importación idempotente de los ~70 pedidos históricos exportados desde Google Sheets a CSV.

## Fuera de alcance

### Backlog futuro (v2)
- Tablas auxiliares actuales del Google Sheets: registro de gastos/insumos (`Pagado con Spiro` vs `No Spiro`), control de efectivo en mano por persona, tareas de postproceso (lijado/pintado) y lista manual de prioridad de impresión.
- Control físico de stock de bobinas de filamento y cálculo automático de costos/precios de venta.
- Cálculo dinámico de fecha estimada según horas acumuladas en cola de impresión.

### Exclusiones definitivas del proyecto
- **Gestión de impresoras / múltiples impresoras**: el emprendimiento opera sobre una única impresora sin necesidad de modelar ni trackear máquinas.
- **Autenticación, login y roles multiusuario**: el sistema es 100% interno y local para el operador.
- **Almacenamiento binario de archivos**: no se suben ni guardan `.stl`, `.gcode` ni imágenes dentro del servidor o base de datos (solo URLs o rutas locales).
- **Pasarela de pagos o integración WhatsApp API**: los pagos son externos y el WhatsApp se almacena solo como texto plano.

## Métricas de éxito

- **100%** de los ~70 pedidos históricos de Google Sheets migrados y consultables en el sistema tras la puesta en marcha.
- **0** eliminaciones físicas que rompan el historial de clientes, pedidos o modelos.
- **< 10 segundos** para consultar la bitácora de impresiones buenas/malas de un modelo antes de lanzar una reimpresión.
- **100%** de los pedidos con trazabilidad clara entre monto total, señas/pagos acumulados, medio de pago y saldo pendiente.
