# Funcionalidades

Organizadas por **épica** y **historia de usuario** para el alcance v1.0.

## Épica 1: Infraestructura Base y Configuración

### US-001 — Inicialización del backend, Flyway y frontend conectado
**Como** operador desarrollador
**Quiero** contar con el esqueleto Spring Boot + Flyway conectado a Neon PostgreSQL y la app React + TypeScript + Vite configurada
**Para** construir cada módulo de forma mantenible y validada desde el primer día

**Criterios de aceptación**:
- [x] CA-1: El backend arranca con Java 25, Spring Boot 4.2.0 y `hibernate.ddl-auto=validate`.
- [x] CA-2: Flyway ejecuta las migraciones iniciales `V1__init_schema.sql` y `V2__partial_unique_indexes.sql` sobre Neon creando las 6 tablas y sus índices parciales.
- [x] CA-3: Las credenciales de Neon se leen exclusivamente desde variables de entorno (`.env` / `.env.local` ignorados por Git).
- [x] CA-4: El frontend React + Vite compila con TypeScript estricto (`npm run build`) y consume `/api/v1/health`.

**Reglas relacionadas**: RN-GL-01, RN-GL-02

---

## Épica 2: Gestión de Clientes

### US-002 — Registrar y editar clientes livianos
**Como** operador
**Quiero** dar de alta y modificar clientes usando nombre completo o apodo, WhatsApp (texto) e Instagram opcionales
**Para** cargar pedidos rápido sin exigir DNI ni correo electrónico

**Criterios de aceptación**:
- [ ] CA-1: Permite guardar un cliente con al menos `nombre_completo` o `apodo`.
- [ ] CA-2: `whatsapp` e `instagram` son campos separados y opcionales, rechazando duplicados entre clientes activos con mensaje claro.
- [ ] CA-3: Los campos DNI y correo no existen en el formulario ni en el modelo.

**Reglas relacionadas**: RN-CL-01, RN-CL-02, RN-CL-03

### US-003 — Buscar, consultar historial y dar de baja lógica a un cliente
**Como** operador
**Quiero** buscar clientes por nombre, apodo, WhatsApp o Instagram, ver sus pedidos y dar de baja lógica si hace falta
**Para** mantener ordenada la cartera sin perder el historial comercial

**Criterios de aceptación**:
- [ ] CA-1: El buscador filtra clientes activos por cualquiera de sus identificadores.
- [ ] CA-2: La ficha muestra todos sus pedidos históricos y totales acumulados.
- [ ] CA-3: La baja marca `activo = false` y `deleted_at`; si tiene pedidos activos no finalizados, advierte/bloquea según corresponda sin borrar físicamente ningún registro.

**Reglas relacionadas**: RN-CL-04, RN-GL-01

---

## Épica 3: Biblioteca de Modelos y Bitácora Técnica

### US-004 — Administrar fichas de modelos 3D
**Como** operador
**Quiero** registrar modelos 3D con nombre y campos opcionales (categoría, link de MakerWorld/Cults3D, link de publicidad en Drive, ruta local y notas)
**Para** centralizar lo que antes estaba disperso entre Miro y carpetas de Windows

**Criterios de aceptación**:
- [ ] CA-1: Solo `nombre` es obligatorio al crear o editar un modelo.
- [ ] CA-2: `url_origen` y `url_publicidad_drive` se muestran como enlaces clicables que abren en nueva pestaña.
- [ ] CA-3: `ruta_archivo_local` permite copiar la ruta rápidamente al portapapeles.
- [ ] CA-4: La baja es lógica (`activo = false`) manteniendo la integridad con `pedido_productos`.

**Reglas relacionadas**: RN-MO-01, RN-MO-03, RN-GL-01, RN-GL-03

### US-005 — Consultar la bitácora de impresiones buenas y malas del modelo
**Como** operador
**Quiero** ver dentro de la ficha de cada modelo todas las impresiones anteriores (`BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`), sus parámetros y observaciones
**Para** repetir configuraciones exitosas y evitar errores pasados antes de laminar

**Criterios de aceptación**:
- [ ] CA-1: Lista cronológica inversa de los trabajos vinculados a ese modelo (a través de `pedido_productos`).
- [ ] CA-2: Muestra filamento, gramos, horas, resultado y notas técnicas aunque falte alguno de los campos opcionales.
- [ ] CA-3: Permite filtrar rápidamente por intentos exitosos vs. con detalles o problemas detectados (`BIEN` / `CON_DETALLES` / `PROBLEMA_DETECTADO`).

**Reglas relacionadas**: RN-MO-02, RN-TI-03

---

## Épica 4: Pedidos, Productos y Pagos

### US-006 — Crear y editar pedidos multi-producto (incluyendo consulta sin precio)
**Como** operador
**Quiero** crear pedidos con uno o más productos, permitiendo dejar precios pendientes si todavía es una consulta
**Para** reflejar cómo entran realmente los pedidos en Spiro

**Criterios de aceptación**:
- [ ] CA-1: Permite agregar/quitar múltiples líneas de producto (vinculadas opcionalmente a un `modelo_id` y con `ruta_archivo_ajustado` opcional).
- [ ] CA-2: Permite guardar el pedido en estado `SOLICITADO` con precios `null` (`Pendiente de cotizar`).
- [ ] CA-3: Calcula automáticamente `monto_total` cuando los ítems tienen precio, permitiendo editarlo manualmente.

**Reglas relacionadas**: RN-PE-01, RN-PE-07, RN-PE-08

### US-007 — Calcular fecha estimada automática y validar reglas con excepción manual
**Como** operador
**Quiero** que la fecha estimada se calcule por defecto como `fecha_seña + 14 días` (editable) y que el sistema advierta pero permita excepciones de seña, plazo y entrega
**Para** mantener control comercial sin bloquear pedidos de familiares o urgencias

**Criterios de aceptación**:
- [ ] CA-1: Al cargar seña o pasar a producción, propone `fecha_estimada = fecha + 14 días` editable en el formulario.
- [ ] CA-2: Si la seña es `< 50%` del total, la fecha estimada sale de 7–30 días o se intenta entregar con saldo pendiente, muestra advertencia clara y solicita confirmar la excepción (`excepcion_sena`, `excepcion_plazo`, `excepcion_entrega`) + nota opcional.
- [ ] CA-3: Queda registro explícito de qué pedidos tuvieron excepción aplicada.

**Reglas relacionadas**: RN-PE-02, RN-PE-03, RN-PE-04, RN-PE-05

### US-008 — Registrar pagos/señas con medio de pago y gestionar estados/cancelación
**Como** operador
**Quiero** registrar señas, pagos parciales o saldos indicando `EFECTIVO` o `TRANSFERENCIA`, y cancelar/dar de baja lógica un pedido si se cae
**Para** tener el saldo adeudado siempre exacto y saber por qué medio entró el dinero

**Criterios de aceptación**:
- [ ] CA-1: Cada pago registrado actualiza `monto_pagado`, `monto_sena` (si es tipo `SENA`), `medio_pago` (`EFECTIVO`/`TRANSFERENCIA`/`MIXTO`) y `fecha_saldado`.
- [ ] CA-2: Permite anular lógicamente un pago erróneo recalculando los totales del pedido.
- [ ] CA-3: Cancelar o eliminar lógicamente un pedido marca `estado = CANCELADO` y/o `activo = false` sin borrar registros.

**Reglas relacionadas**: RN-PE-06, RN-GL-01

### US-009 — Filtrar y listar pedidos con vistas rápidas
**Como** operador
**Quiero** filtrar pedidos por estado, cliente, número de pedido y vistas rápidas (por imprimir, saldos pendientes, entregas de la semana, atrasados)
**Para** organizar el trabajo diario de un vistazo

**Criterios de aceptación**:
- [ ] CA-1: Soporta búsqueda por número de pedido o nombre/apodo de cliente.
- [ ] CA-2: Incluye filtros rápidos equivalentes a la planilla/bosquejos: `En consulta`, `Por imprimir`, `Con saldo pendiente`, `Entregas de esta semana`, `Atrasados`.

**Reglas relacionadas**: RN-PE-01, RN-PE-08

---

## Épica 5: Trabajos de Impresión

### US-010 — Gestionar cola de trabajos de impresión y registrar notas en bitácora
**Como** operador
**Quiero** crear y actualizar trabajos de impresión sobre productos pendientes, registrando opcionalmente filamento, horas y resultado/notas (`BIEN` / `CON_DETALLES` / `PROBLEMA_DETECTADO`)
**Para** saber qué falta imprimir y nutrir automáticamente la bitácora del modelo

**Criterios de aceptación**:
- [ ] CA-1: Muestra listado de `pedido_productos` pendientes de impresión con su fecha estimada y link al modelo.
- [ ] CA-2: Permite iniciar un trabajo (`IMPRIMIENDO`) y completarlo (`IMPRESO`) con campos técnicos opcionales.
- [ ] CA-3: Si una impresión sale mal, permite guardar una nota técnica opcional en la bitácora manteniendo el trabajo y producto en pendiente para reintentar (sin estado `FALLIDO`).
- [ ] CA-4: Cuando todos los productos activos del pedido quedan `REALIZADO`, actualiza o sugiere actualizar el pedido a `REALIZADO`.

**Reglas relacionadas**: RN-TI-01, RN-TI-02, RN-TI-03, RN-MO-02, RN-PE-08

---

## Épica 6: Reportes Operativos y Comerciales

### US-011 — Reporte de clientes frecuentes y modelos más vendidos (RF07 / RF08)
**Como** operador
**Quiero** consultar los clientes con más pedidos y facturación en un rango de fechas, y el ranking histórico de modelos más vendidos
**Para** tomar decisiones comerciales y promociones

**Criterios de aceptación**:
- [ ] CA-1: Permite filtrar clientes frecuentes por rango `fechaDesde` / `fechaHasta`, mostrando cantidad de pedidos y facturación total (excluyendo cancelados/inactivos).
- [ ] CA-2: Muestra modelos ordenados por unidades vendidas e ingresos generados.

**Reglas relacionadas**: RN-GL-01

### US-012 — Reporte de pendientes de impresión y saldos adeudados
**Como** operador
**Quiero** ver en un tablero resumen los trabajos pendientes de impresión ordenados por urgencia y los pedidos con saldo pendiente de cobro
**Para** priorizar producción y cobranzas

**Criterios de aceptación**:
- [ ] CA-1: Lista productos pendientes ordenados por `fecha_estimada` ascendente.
- [ ] CA-2: Lista pedidos entregados o en curso donde `monto_pagado < monto_total`, mostrando saldo adeudado.

**Reglas relacionadas**: RN-PE-05, RN-PE-06

---

## Épica 7: Migración Histórica desde Google Sheets

### US-013 — Importador idempotente de pedidos históricos vía CSV
**Como** operador
**Quiero** importar el archivo CSV exportado desde mi Google Sheets actual con una vista previa de validación
**Para** arrancar SpiroSystem con mis ~70 pedidos reales sin cargarlos uno por uno ni duplicar clientes

**Criterios de aceptación**:
- [ ] CA-1: Soporta modo *dry-run* (previsualización de clientes detectados, pedidos, advertencias por precios faltantes `PONER PRECIO` y filas ya existentes) antes de persistir.
- [ ] CA-2: Es idempotente por `numero_pedido`: re-ejecutar el importador no duplica pedidos ni clientes normalizados por nombre/apodo.
- [ ] CA-3: Marca automáticamente las banderas de excepción histórica cuando corresponda (ej. pedidos viejos entregados sin seña del 50% registrada).

**Reglas relacionadas**: RN-CL-01, RN-PE-01, RN-PE-03, RN-PE-05
