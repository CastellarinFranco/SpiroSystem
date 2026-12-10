+# Discovery — SpiroSystem

**Fecha**: 2026-12-10
**Fuentes investigadas**: `PF - Proyecto Final de Bases de Datos.pdf` (tomado como borrador inicial revisado) y planilla operativa real de Spiro en Google Sheets (~70 pedidos históricos, 2 páginas). Sin scraping web (sistema 100% interno).

## 1. Problema que resuelve

Centralizar la gestión operativa interna de **Spiro** (emprendimiento de fabricación aditiva / impresión 3D), cuya información hoy vive fragmentada entre Google Sheets, tableros de Miro y carpetas locales. Esta dispersión provoca errores manuales, falta de trazabilidad entre pedidos, señas, archivos ajustados e historial técnico de lo que salió bien o mal en cada modelo.

## 2. Usuarios / roles

- **Operador / Administrador (Franco)**: único rol en la v1. Sistema 100% interno sin acceso público ni login. Carga y consulta clientes, pedidos, pagos, biblioteca de modelos, bitácora de impresiones, trabajos de impresión y reportes.

## 3. Casos de uso

1. Como operador, quiero registrar clientes solo con su nombre o apodo y medios de contacto opcionales (`whatsapp` e `instagram`), para dar de alta pedidos rápido sin pedir DNI ni correo.
2. Como operador, quiero cargar pedidos con uno o más productos (incluso en consulta inicial sin precio cerrado), calcular automáticamente la fecha estimada editable (`fecha_seña + 14 días`) y registrar señas, saldos y medio de pago (`Efectivo` o `Transferencia`), para controlar cobros y entregas sin perder excepciones de confianza.
3. Como operador, quiero mantener una biblioteca de modelos 3D con links clicables a su origen (MakerWorld/Cults3D) y carpeta de publicidad (Google Drive), rutas locales y una bitácora de impresiones buenas/malas, para reutilizar parámetros exitosos antes de volver a imprimir.
4. Como operador, quiero seguir cada trabajo de impresión vinculado a un producto de un pedido (manteniéndolo pendiente si falla y anotando opcionalmente la causa en la bitácora), para saber qué falta producir.
5. Como operador, quiero consultar reportes de clientes frecuentes, modelos más vendidos, trabajos pendientes y saldos adeudados, además de migrar los ~70 pedidos históricos de Google Sheets, para operar con todo el historial unificado.

## 4. Competidores / soluciones existentes

| Solución | Problema que resuelve | Pricing | Diferenciadores / Motivo de reemplazo |
|---|---|---|---|
| Google Sheets + Miro + carpetas (actual) | Registro manual de pedidos, catálogo visual y archivos en PC | Gratuito | Fragmentado, propenso a inconsistencias y sin vínculo directo entre pedido, archivo y bitácora técnica |
| 3DPBOSS | Gestión SaaS específica para granjas/emprendimientos 3D | Suscripción mensual en USD | Costo fijo en dólares y *vendor lock-in* |
| Layers | Planificación de trabajos y pedidos de impresión 3D | Suscripción mensual en USD | Costo fijo desproporcionado para el volumen actual y ecosistema cerrado |
| Odoo | ERP general (inventario, ventas, producción) | Licencias / implementación | Sobredimensionado para las necesidades actuales de Spiro |

**Notas**: El PDF universitario sirvió como base conceptual inicial, pero se adaptó a la operación real observada en la planilla de Google Sheets.

## 5. Funcionalidades necesarias

- **Clientes**: ID autogenerado, nombre completo o apodo, `whatsapp` (texto plano) e `instagram` como campos separados, opcionales y únicos cuando existen. Sin DNI ni correo.
- **Pedidos y productos**: múltiples productos por pedido con avance independiente; soporte para pedidos en consulta inicial sin precio cerrado (`Solicitado`); cálculo estático editable de `fecha_estimada` (`fecha_seña + 14 días`); registro de `monto_seña`, `monto_pagado`, `monto_total` y `medio_pago` (`Efectivo` / `Transferencia`); estado `Cancelado`.
- **Biblioteca de modelos + bitácora de impresiones**: ficha de modelo con todos sus campos complementarios opcionales (URL clicable a MakerWorld/Cults3D, link clicable a publicidad en Google Drive, ruta local en PC, notas técnicas permanentes) e historial de observaciones de impresiones exitosas o fallidas.
- **Trabajos de impresión**: asociados únicamente a productos de pedidos (sin pruebas sueltas fuera de pedido). Si un trabajo falla, permanece pendiente para reimpresión y opcionalmente deja nota en la bitácora del modelo.
- **Migración inicial**: importación del historial de ~70 pedidos desde la planilla actual de Google Sheets.
- **Reportes básicos**: clientes frecuentes por rango de fechas, modelos más vendidos históricamente, pedidos/trabajos pendientes de impresión y pedidos con saldo pendiente.
- **Integridad referencial**: impedir la eliminación física de clientes con pedidos registrados o modelos con productos asociados.

## 6. Funcionalidades opcionales

- **Tablas auxiliares de la planilla actual (v2)**: registro de gastos/insumos (`Pagado con Spiro` vs `No Spiro`), control de efectivo en mano por persona, tareas de postproceso (lijado/pintado) y lista manual de prioridad de impresión.
- **Stock y costos (v2)**: inventario físico de bobinas de filamento y cálculo automático de costos/precios de venta.
- **Fecha estimada dinámica (v2)**: estimación automática de entrega según horas acumuladas en cola de impresión.

## 7. Reglas de negocio

- **Seña mínima ≥ 50%, ventana de entrega 7–30 días (default `fecha_seña + 14 días`) y entrega con saldo completo**: funcionan como reglas por defecto con advertencia visual, pero **todas permiten excepción manual** (por ejemplo, familiares, conocidos o urgencias).
- **Unicidad de contacto**: no se pueden registrar dos clientes distintos con el mismo `whatsapp` o el mismo `instagram` cuando esos campos estén cargados.
- **Integridad referencial**: no se permite eliminar físicamente clientes con pedidos ni modelos referenciados por productos.
- **Fallo de impresión**: si un trabajo de impresión falla, el ítem permanece pendiente hasta completarse y puede registrar la observación del fallo en la bitácora del modelo.
- **Precios manuales**: el precio de cada producto se define manualmente y puede quedar pendiente mientras el pedido está en consulta inicial.

## 8. Integraciones

- **Links clicables externos (sin API)**: URLs hacia MakerWorld/Cults3D y carpetas/archivos de Google Drive para publicidad.
- **WhatsApp**: guardado únicamente como texto plano (sin API ni enlace automático `wa.me`).
- **Pagos**: externos al sistema (sin pasarela ni almacenamiento de datos financieros sensibles).
- **Base de datos cloud**: PostgreSQL gestionado en **Neon (free tier)** (0.5 GB de almacenamiento, *auto-wake* y SQL estándar).

## 9. Restricciones

- **Presupuesto \$0**: sin costos de licencias ni hosting (capa gratuita de Neon y ejecución local del backend/frontend en v1).
- **Stack tecnológico**: alineado a `sistemamodelo/` — Java 21, Gradle, Spring Boot 3.2.5, JPA/Hibernate, Lombok y PostgreSQL en backend; `npm` / TypeScript / Vite en frontend, trabajando bajo metodología **OpenSpec**.
- **Sin almacenamiento binario**: el sistema no sube ni almacena archivos `.stl`, `.gcode` ni imágenes; solo guarda URLs o rutas locales.
- **Exclusiones definitivas del proyecto**: queda explícitamente fuera del sistema la gestión de impresoras / múltiples impresoras y cualquier sistema de autenticación o roles multiusuario.

## 10. Riesgos

- **Límites o suspensión de Neon free**: mitigado por el bajo volumen de datos (solo texto/URLs, muy por debajo de 500 MB), *auto-wake* transparente (~1 s) y respaldos periódicos con `pg_dump`.
- **Rutas locales frágiles en Windows**: mover o renombrar carpetas en la PC puede invalidar rutas locales guardadas; mitigado manteniendo una carpeta base estable o usando links de Drive.
- **Exposición de credenciales de base de datos**: la URL/contraseña de Neon requiere manejo estricto por variables de entorno (`.env` en `.gitignore`), nunca versionadas en Git.
- **Consistencia de datos históricos al migrar**: la planilla actual tiene filas con precios pendientes (`PONER PRECIO`), apodos repetidos o formatos heterogéneos que requerirán limpieza/validación previa al importar.
- **Rigidez heredada del PDF**: copiar literalmente los `CHECK` estrictos del trabajo académico rompería las excepciones reales de negocio y los pedidos sin precio inicial.

## 11. Preguntas abiertas

- **Frontend**: definir en Fase 2 (`kb`) si se mantiene TypeScript + Vite vanilla (idéntico a `sistemamodelo/` TP6) o React + TypeScript + Vite.
- **Evolución de esquema e importación**: definir en Fase 2 (`kb`) la herramienta de migraciones sobre Neon (Flyway vs. `hibernate.ddl-auto=update`) y la estrategia de carga del histórico de ~70 pedidos de Google Sheets.
