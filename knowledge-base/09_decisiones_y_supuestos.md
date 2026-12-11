# Decisiones y Supuestos

## Decisiones documentadas

### DD-01 — PostgreSQL alojado en Neon (capa gratuita)
**Decisión**: Utilizar Neon Free Tier como instancia PostgreSQL estándar.
**Contexto**: Se necesitaba respaldo en la nube y bajo mantenimiento con presupuesto \$0, evitando riesgos de perder datos locales.
**Alternativas consideradas**: PostgreSQL local en Windows; Supabase free tier; SQLite.
**Justificación**: El volumen de texto/URLs ocupa una fracción mínima de los 500 MB gratuitos; Neon ofrece *auto-wake* transparente (~1 s) sin pausa semanal manual como Supabase y mantiene compatibilidad total con JPA y `pg_dump`.
**Trade-offs aceptados**: Dependencia de conexión a internet al usar la app y breve latencia en la primera consulta tras inactividad.

### DD-02 — Migraciones versionadas con Flyway y `ddl-auto=validate`
**Decisión**: Incorporar Flyway en Spring Boot y desactivar la mutación automática de esquema por Hibernate (`validate`).
**Contexto**: A diferencia de un TP descartable, la base Neon contendrá datos reales del emprendimiento (~70 pedidos históricos + operación diaria).
**Alternativas consideradas**: `spring.jpa.hibernate.ddl-auto=update`.
**Justificación**: Prioridad en **mantenibilidad**: Flyway permite índices parciales de PostgreSQL (`WHERE activo = true`), evolución segura y verificación estricta entre esquema SQL y entidades Java.
**Trade-offs aceptados**: Requiere escribir un archivo SQL `V{N}__*.sql` ante cada cambio de tabla.

### DD-03 — Backend en capas alineado a `sistemamodelo/` (TP6)
**Decisión**: Java 25, Spring Boot 4.2.0, Gradle 9.9.4, JPA/Hibernate y Lombok 1.18.48 organizados en paquetes `config/controllers/dto/entities/enums/exceptions/repository/services/util`.
**Contexto**: El usuario ya domina la estructura de `sistemamodelo/` y busca mantener esa forma de trabajo bajo OpenSpec.
**Alternativas consideradas**: Arquitectura hexagonal compleja o Node/Express.
**Justificación**: Familiaridad directa, tipado fuerte y alta mantenibilidad sin sobreingeniería.
**Trade-offs aceptados**: Mayor verbosidad inicial de DTOs frente a un backend dinámico.

### DD-04 — Frontend en React + TypeScript + Vite
**Decisión**: Usar React sobre TypeScript + Vite (`npm`) en lugar de manipulación DOM vanilla.
**Contexto**: `sistemamodelo` TP6 usa TypeScript + Vite vanilla, pero Spiro requiere formularios multi-producto, alertas interactivas de excepción, filtros de pedidos y vista de bitácora.
**Alternativas consideradas**: TypeScript + Vite vanilla.
**Justificación**: Reduce código repetitivo de estado/DOM y mejora la mantenibilidad del UI.
**Trade-offs aceptados**: El shell base (`C-01`) utiliza pestañas por estado local y el enrutamiento con `react-router-dom` se suma junto con las pantallas operativas de Fase 4.

### DD-05 — Baja lógica universal (sin `DELETE` físico)
**Decisión**: Toda eliminación en el sistema es baja lógica (`activo = FALSE`, `deleted_at`) acompañada de `ON DELETE RESTRICT` en PostgreSQL.
**Contexto**: El usuario definió explícitamente que nada se borra del historial.
**Alternativas consideradas**: Hard delete en entidades secundarias o borrado en cascada como en el PDF original.
**Justificación**: Preserva auditoría de clientes, pedidos, pagos e intentos fallidos en la bitácora.
**Trade-offs aceptados**: Requiere filtrar `activo = TRUE` en consultas e índices únicos parciales en PostgreSQL.

### DD-06 — Reglas comerciales flexibles con advertencia y flags de excepción
**Decisión**: Sacar los `CHECK` rígidos de seña ≥ 50%, ventana 7–30 días y entrega saldada de la BD y manejarlos en `PedidoService` con confirmación explícita (`excepcion_*`).
**Contexto**: La planilla real mostró múltiples pedidos a familiares/conocidos sin seña y entregas de confianza.
**Alternativas consideradas**: Bloqueos estrictos en SQL como en el PDF universitario.
**Justificación**: Evita que el operador tenga que falsear datos para poder cargar un pedido real.
**Trade-offs aceptados**: Requiere diálogo de confirmación claro en frontend y backend.

### DD-07 — Exclusión definitiva de entidad Impresoras y Autenticación
**Decisión**: No modelar impresoras ni login/roles en ningún release planificado.
**Contexto**: Spiro trabaja sobre una sola Creality Ender 3 V3 SE usada y es operado internamente por el dueño.
**Alternativas consideradas**: Dejar impresoras/login como módulo v2 opcional.
**Justificación**: Simplifica el modelo y el flujo de trabajo eliminando fricción sin valor real.
**Trade-offs aceptados**: Si en el futuro lejano se sumaran múltiples impresoras o usuarios externos, requerirá un cambio nuevo desde OpenSpec.

### DD-08 — Sin almacenamiento binario de archivos
**Decisión**: Guardar únicamente URLs clicables (MakerWorld/Cults3D, Drive de publicidad) y rutas locales de texto.
**Contexto**: Los archivos `.stl`/`.gcode` son pesados y ya viven organizados en la PC/Drive del operador.
**Alternativas consideradas**: Subida de archivos a S3/Cloudflare R2 o base de datos.
**Justificación**: Mantiene costo \$0 y consumo despreciable en los 500 MB de Neon.
**Trade-offs aceptados**: Las rutas locales no se validan automáticamente desde el navegador ni funcionan desde otra PC si no están en Drive.

### DD-09 — Separación de `pagos_pedido` y `pedido_productos`
**Decisión**: Desdoblar los pagos en tabla `pagos_pedido` (con `medio_pago`) y mantener `pedido_productos` con estado propio por ítem.
**Contexto**: En la planilla real hay pedidos donde un producto ya se realizó y otro sigue solicitado, o pagos parciales en distintos momentos/medios.
**Alternativas consideradas**: Mantener todos los datos de pago en columnas planas de `pedidos` como en el PDF.
**Justificación**: Permite registrar múltiples pagos con su medio real sin perder trazabilidad.
**Trade-offs aceptados**: Dos tablas adicionales simples, gestionadas por el mismo módulo de pedidos.

---

## Supuestos inferidos

### SU-01 — Ejecución local contra Neon
**Supuesto**: Tanto el backend Spring Boot como el frontend Vite correrán localmente en la PC del operador apuntando a Neon en la nube (sin hosting pago de backend en v1).
**Origen**: Restricción de presupuesto \$0 y uso interno monousuario.
**Riesgo si es falso**: Si se quisiera acceder desde el celular fuera de casa, habría que desplegar backend/frontend en un PaaS gratuito (Render/Vercel/Koyeb).
**Cómo validar**: Confirmar en el primer change si alcanza con ejecución local.

### SU-02 — Exportación limpia de Google Sheets a CSV
**Supuesto**: La planilla actual de Google Sheets puede exportarse a `.csv` conservando las columnas de pedidos principales (1 a ~70) separadas de las 4 tablas auxiliares laterales.
**Origen**: PDF adjunto de la planilla real.
**Riesgo si es falso**: El importador tendría que ignorar o limpiar columnas desplazadas a la derecha.
**Cómo validar**: Revisar el `.csv` exportado real antes de ejecutar el change de migración histórica.

### SU-03 — Moneda única en Pesos Argentinos (ARS)
**Supuesto**: Todos los montos históricos y nuevos se expresan en ARS (`NUMERIC(12,2)`).
**Origen**: Planilla real y PDF (valores en `$` argentinos).
**Riesgo si es falso**: Requeriría campo `moneda` por pedido.
**Cómo validar**: Confirmar durante la migración histórica si algún pedido usa USD.

### SU-04 — Redondeo y edición manual del total
**Supuesto**: Aunque `monto_total` se sugiere sumando `cantidad * precio_unitario`, el operador puede ajustarlo manualmente (por descuentos o redondeos).
**Origen**: Casos en la planilla real donde el total difiere levemente del unitario.
**Riesgo si es falso**: Ninguno grave, simplemente se bloquea la edición manual si no hace falta.
**Cómo validar**: Verificar en el mockup/change de pedidos.
