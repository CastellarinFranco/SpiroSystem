# CHANGES — Secuencia de Implementación

> Índice canónico de todos los changes del proyecto **SpiroSystem**.
> Cada change es atómico: un agente puede implementarlo en una sesión (~4-6 horas).
> **Leer este archivo antes de empezar un item.**

---

## Cómo usar este documento

1. Identificar el item a implementar y verificar que sus dependencias figuran completas en este roadmap.
2. Leer los docs de la knowledge-base indicados en "Leer antes".
3. Acordar el alcance y los criterios de aceptación del item.
4. Implementar, verificar los criterios acordados y registrar la evidencia.
5. Marcar el checkbox `[x]` en este archivo al completar la verificación técnica.

Conservá los IDs de las fichas al editar o reordenar. Si el proyecto usa ClickUp,
este roadmap conserva el alcance y las dependencias. Consultá el responsable y el estado operativo
en ClickUp y el último dato confirmado en `.active-stack/roadmap.json`.

## Revisión de PR en equipo

En modo equipo, al abrir un PR solicitá revisión al responsable de la siguiente
ficha elegible según el orden de este roadmap. Saltá fichas con cierre u omisión
confirmados. Si no hay ficha siguiente, su responsable no está confirmado,
es el autor o no está disponible, el equipo aprueba un revisor independiente
y registra su identidad en el PR.

El revisor comprueba el SHA actual y los checks requeridos. Si todo está
correcto, aprueba y fusiona el PR tras cumplir las revisiones y checks exigidos.
Si encuentra errores, solicita cambios y devuelve el PR abierto al autor.
El autor actualiza la misma rama y pide otra revisión del nuevo SHA.

---

## Árbol de dependencias

```text
C-01 project-bootstrap-and-schema              ← desbloquea maestros
  ├── C-02 clientes-backend-api
  └── C-03 modelos-backend-api
        │
        └── C-04 pedidos-y-productos-backend   ← (requiere C-02 + C-03)
              ├── C-05 pagos-pedido-backend
              │     └── C-10 migracion-historica-sheets-csv
              └── C-06 trabajos-impresion-y-bitacora-backend
                    ├── C-07 clientes-y-modelos-frontend      ← (requiere C-02 + C-03 + C-06)
                    ├── C-08 pedidos-pagos-y-trabajos-frontend ← (requiere C-04 + C-05 + C-06)
                    └── C-09 reportes-operativos-y-comerciales ← (requiere C-05 + C-06)
```

### Paralelismo por fase

> Cada "gate" es un punto de sincronización. Los changes dentro de un grupo pueden ejecutarse en paralelo.

```text
GATE 0: ninguna
  → C-01 project-bootstrap-and-schema                 [Agente A]

GATE 1: C-01 ✓                                        ← PRIMER FORK (2 paralelos)
  → C-02 clientes-backend-api                         [Agente A]
  → C-03 modelos-backend-api                          [Agente B]

GATE 2: C-02 + C-03 ✓
  → C-04 pedidos-y-productos-backend                  [Agente A]

GATE 3: C-04 ✓                                        ← FORK BACKEND (2 paralelos)
  → C-05 pagos-pedido-backend                         [Agente A]
  → C-06 trabajos-impresion-y-bitacora-backend        [Agente B]

GATE 4: C-05 + C-06 ✓                                 ← FORK FINAL (4 paralelos)
  → C-07 clientes-y-modelos-frontend                  [Agente C]
  → C-08 pedidos-pagos-y-trabajos-frontend            [Agente A]
  → C-09 reportes-operativos-y-comerciales            [Agente B]
  → C-10 migracion-historica-sheets-csv               [Agente B — tras C-09 o en paralelo]
```

### Camino crítico (6 changes — mínimo irreducible)

```text
C-01 → C-02 → C-04 → C-05 → C-08 → C-10*
```
*(Nota: `C-09` y `C-10` pueden cerrar en paralelo en el último paso tras `C-05` + `C-06`; ambos son indispensables para salir con histórico migrado y reportes v1.)*

### Plan óptimo con 3 agentes

```text
Paso │ Agente A (Backend Core)              │ Agente B (Backend Aux)                 │ Agente C (Frontend)
─────┼──────────────────────────────────────┼────────────────────────────────────────┼───────────────────────────────────────
  1  │ C-01 project-bootstrap-and-schema    │ —                                      │ —
  2  │ C-02 clientes-backend-api            │ C-03 modelos-backend-api               │ —
  3  │ C-04 pedidos-y-productos-backend     │ —                                      │ —
  4  │ C-05 pagos-pedido-backend            │ C-06 trabajos-impresion-y-bitacora-be  │ —
  5  │ C-08 pedidos-pagos-y-trabajos-fe     │ C-10 migracion-historica-sheets-csv    │ C-07 clientes-y-modelos-frontend
  6  │ —                                    │ C-09 reportes-operativos-y-comerciales │ —
```

---

## FASE 1 — Infraestructura Base y Esquema

### [C-01] `project-bootstrap-and-schema`
- **Estado**: `[x]` completado
- **Scope**: Scaffolding del monorepo, configuración Flyway/Neon y shell inicial de React
  - `elsistema/backend/`: proyecto Gradle 9.9.4 con Java 25, Spring Boot 4.2.0 (`web`, `data-jpa`, `validation`, `test`), Lombok 1.18.48, PostgreSQL driver 42.7.3, `spring-boot-starter-flyway` y `flyway-database-postgresql`
  - Paquetes base `com.spirosystem.*` (`config`, `controllers`, `dto`, `entities`, `enums`, `exceptions`, `repository`, `services`, `util`), `CorsConfig`, `GlobalExceptionHandler` y `GET /api/v1/health`
  - `BaseEntity` con `activo`, `created_at`, `updated_at`, `deleted_at` y `spring.jpa.hibernate.ddl-auto=validate`
  - Migración Flyway `db/migration/common/V1__init_schema.sql` + `db/migration/postgresql/V2__partial_unique_indexes.sql`: 6 tablas (`clientes`, `modelos`, `pedidos`, `pedido_productos`, `pagos_pedido`, `trabajos_impresion`), `ON DELETE RESTRICT` e índices únicos parciales (`WHERE activo = TRUE`)
  - `.env.example` documentando variables de Neon (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, etc.)
  - `elsistema/frontend/`: React + TypeScript + Vite 7.3+ (`npm run dev|build|preview`) importando tokens y activos aprobados de `design-system/` (header bordó `#4C182E` + dorado `#F0BB31` y navegación base)
  - Tests: arranque de contexto Spring Boot, validación de esquema Flyway vs. entidades JPA y `npm run build` sin errores
- **Dependencias**: ninguna
- **Governance**: ALTO
- **Leer antes**:
  - `knowledge-base/02_descripcion_general.md` §Stack tecnológico
  - `knowledge-base/04_modelo_de_datos.md` §Entidades
  - `knowledge-base/08_arquitectura_propuesta.md` §Estructura de directorios
  - `design-system/README.md`

---

## FASE 2 — Maestros Core (Clientes y Biblioteca de Modelos)

> `C-02` y `C-03` no dependen entre sí y pueden ejecutarse en paralelo tras archivar `C-01`.

### [C-02] `clientes-backend-api`
- **Estado**: `[x]` completado
- **Scope**: CRUD y baja lógica de clientes livianos sin DNI ni correo
  - Entidad `Cliente` + `ClienteRepository` con búsqueda por nombre/apodo/WhatsApp/Instagram y consultas filtradas por `activo = TRUE`
  - `ClienteService`: validar `RN-CL-01..04` (al menos `nombre_completo` o `apodo`, `whatsapp` texto plano e `instagram` separados/opcionales con unicidad en activos, protección frente a pedidos activos al dar de baja)
  - DTOs (`ClienteRequest`, `ClienteResponse`, `ClienteResumenResponse`) y `ClienteController` (`/api/v1/clientes`)
  - Tests: alta válida, rechazo por identidad vacía, rechazo `409 Conflict` en WhatsApp/Instagram duplicado activo, reutilización tras baja lógica
- **Dependencias**: `C-01`
- **Governance**: MEDIO
- **Leer antes**:
  - `knowledge-base/04_modelo_de_datos.md` §clientes
  - `knowledge-base/05_reglas_de_negocio.md` §Dominio: Clientes (RN-CL)
  - `knowledge-base/06_funcionalidades.md` §Épica 2

### [C-03] `modelos-backend-api`
- **Estado**: `[x]` completado
- **Scope**: CRUD y baja lógica de biblioteca de modelos 3D con campos complementarios opcionales
  - Entidad `Modelo` + `ModeloRepository` con filtro por nombre y categoría
  - `ModeloService`: validar `RN-MO-01`, `RN-MO-03` (solo `nombre` obligatorio; `url_origen`, `ruta_archivo_local`, `url_publicidad_drive` y `notas_tecnicas` opcionales; baja lógica segura)
  - DTOs (`ModeloRequest`, `ModeloResponse`) y `ModeloController` (`/api/v1/modelos`)
  - Tests: alta mínima solo con nombre, edición de links, búsqueda y baja lógica
- **Dependencias**: `C-01`
- **Governance**: BAJO
- **Leer antes**:
  - `knowledge-base/04_modelo_de_datos.md` §modelos
  - `knowledge-base/05_reglas_de_negocio.md` §Dominio: Biblioteca de Modelos y Bitácora (RN-MO)
  - `knowledge-base/06_funcionalidades.md` §Épica 3

---

## FASE 3 — Pedidos, Pagos y Trabajos de Impresión (Backend)

> `C-05` y `C-06` pueden ejecutarse en paralelo una vez archivado `C-04`.

### [C-04] `pedidos-y-productos-backend`
- **Estado**: `[x]` completado
- **Scope**: Gestión de pedidos multi-producto, consulta sin precio, fecha estimada automática y excepciones comerciales
  - Entidades `Pedido` y `PedidoProducto` + enums `EstadoPedido`, `EstadoProducto`, `MedioPago`
  - `PedidoService`: implementar `RN-PE-01..08` (soporte `SOLICITADO` sin precio, cálculo `fecha_estimada = fecha_base + 14 días` editable, advertencias HTTP 422 con confirmación explícita para `excepcion_sena`, `excepcion_plazo` y `excepcion_entrega`, avance independiente de productos, cancelación y baja lógica)
  - `PedidoController`: `/api/v1/pedidos` con filtros rápidos (`SOLICITADO`, por imprimir, saldo pendiente, entregas de la semana, atrasados), `PATCH /entregar` y baja lógica
  - Tests: pedido en consulta sin precio, cálculo +14 días, rechazo sin flag de excepción, aceptación con `excepcion_*`, transición a `ENTREGADO` y cancelación
- **Dependencias**: `C-02, C-03`
- **Governance**: CRITICO
- **Leer antes**:
  - `knowledge-base/04_modelo_de_datos.md` §pedidos
  - `knowledge-base/05_reglas_de_negocio.md` §Dominio: Pedidos y Pagos (RN-PE)
  - `knowledge-base/07_flujos_principales.md` §Flujo 1

### [C-05] `pagos-pedido-backend`
- **Estado**: `[x]` completado
- **Scope**: Registro y anulación lógica de señas y pagos parciales/totales por medio de pago
  - Entidad `PagoPedido` + enum `TipoPago` (`SENA`, `PARCIAL`, `SALDO`, `TOTAL`) + `PagoPedidoRepository`
  - `PagoService`: implementar `RN-PE-06` (alta de pago > 0, recálculo transaccional de `pedidos.monto_pagado`, `monto_sena`, `fecha_saldado` y `medio_pago = EFECTIVO | TRANSFERENCIA | MIXTO`, anulación lógica con recálculo)
  - `PagoController`: `GET/POST /api/v1/pedidos/{pedidoId}/pagos` y `DELETE /api/v1/pedidos/{pedidoId}/pagos/{pagoId}` (baja lógica)
  - Tests: seña + saldo con medios mixtos, actualización de `fecha_saldado`, anulación lógica y recálculo exacto
- **Dependencias**: `C-04`
- **Governance**: CRITICO
- **Leer antes**:
  - `knowledge-base/04_modelo_de_datos.md` §pagos_pedido
  - `knowledge-base/05_reglas_de_negocio.md` §RN-PE-06
  - `knowledge-base/07_flujos_principales.md` §Flujo 3

### [C-06] `trabajos-impresion-y-bitacora-backend`
- **Estado**: `[x]` completado
- **Scope**: Cola de trabajos de impresión por producto y consulta consolidada de bitácora técnica por modelo
  - Entidad `TrabajoImpresion` con estados `PENDIENTE`, `IMPRIMIENDO`, `IMPRESO` (sin `FALLIDO`) y `ResultadoBitacora` (`BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`)
  - `TrabajoImpresionService`: implementar `RN-TI-01..03` y `RN-MO-02` (campos técnicos opcionales, retorno a `PENDIENTE` / `PENDIENTE_IMPRESION` conservando nota técnica si hubo problema, promoción del producto a `REALIZADO` y del pedido cuando completan todos los ítems activos)
  - Endpoints: `/api/v1/trabajos-impresion` (cola pendiente + transiciones) y `GET /api/v1/modelos/{id}/bitacora`
  - Tests: ciclo completo a `IMPRESO`, retorno a `PENDIENTE` con nota técnica opcional, consulta de bitácora por modelo
- **Dependencias**: `C-04`
- **Governance**: MEDIO
- **Leer antes**:
  - `knowledge-base/04_modelo_de_datos.md` §trabajos_impresion
  - `knowledge-base/05_reglas_de_negocio.md` §Dominio: Trabajos de Impresión (RN-TI)
  - `knowledge-base/07_flujos_principales.md` §Flujo 2

---

## FASE 4 — Frontend Operativo (React + TypeScript + Vite)

> Gate visual obligatorio (`design-mockups` / `system-and-mockups`) antes de implementar `C-07` y `C-08`. Ambos pueden desarrollarse en paralelo tras cerrarse la Fase 3.

### [C-07] `clientes-y-modelos-frontend`
- **Estado**: `[x]` completado
- **Scope**: Módulos React de Clientes y Biblioteca de Modelos con bitácora técnica
  - `features/clientes/`: listado buscable, alta/edición liviana (nombre o apodo + WhatsApp texto + Instagram), validación inline de duplicados, detalle con historial de pedidos y botón `Eliminar`
  - `features/modelos/`: catálogo con filtro por categoría/nombre, links clicables a MakerWorld/Cults3D y Google Drive de publicidad, copiar `ruta_archivo_local`, ficha con bitácora cronológica de notas (`BIEN`, `CON_DETALLES`, `PROBLEMA_DETECTADO`)
  - Mockup HTML aprobado previo según política `system-and-mockups` + tests de componentes/validación
- **Dependencias**: `C-02, C-03, C-06`
- **Governance**: BAJO
- **Leer antes**:
  - `knowledge-base/06_funcionalidades.md` §Épica 2 y Épica 3
  - `knowledge-base/08_arquitectura_propuesta.md` §Estructura de directorios
  - `design-system/brand.md`
  - `design-system/tokens.css`

### [C-08] `pedidos-pagos-y-trabajos-frontend`
- **Estado**: `[x]` completado
- **Scope**: Pantallas operativas de Pedidos, Pagos/Excepciones y Cola de Trabajos de Impresión
  - `features/pedidos/`: listado con vistas rápidas (`Todos`, `Solicitados`, `Por imprimir`, `Con saldo pendiente`, `Atrasados`), columnas separadas `Seña` y `Total`, formulario multi-producto con soporte `A cotizar`, cálculo `+14 días` editable, diálogo de confirmación para excepciones (`excepcion_sena`/`plazo`/`entrega`), registro/anulación de pagos (`Efectivo`/`Transferencia`) y estado `Cancelado` en rojo
  - `features/trabajos/`: cola ordenada por `fecha_estimada`, acceso directo a bitácora del modelo, acciones de estado (`Pendiente de impresión`, `Imprimiendo` en violeta, `Realizado` en verde) y carga de nota técnica opcional si vuelve a pendiente
  - Mockup HTML aprobado previo según política `system-and-mockups` + tests de flujos UI clave
- **Dependencias**: `C-04, C-05, C-06`
- **Governance**: MEDIO
- **Leer antes**:
  - `knowledge-base/06_funcionalidades.md` §Épica 4 y Épica 5
  - `knowledge-base/07_flujos_principales.md` §Flujo 1, Flujo 2 y Flujo 3
  - `design-system/brand.md`
  - `design-system/tokens.css`

---

## FASE 5 — Reportes y Migración Histórica

> `C-09` y `C-10` pueden ejecutarse en paralelo tras completar `C-05` y `C-06`.

### [C-09] `reportes-operativos-y-comerciales`
- **Estado**: `[x]` completado
- **Scope**: Endpoints de reportes RF07/RF08 + operativos y vista de tablero en React
  - `ReporteService` y `ReporteController` (`/api/v1/reportes/clientes-frecuentes`, `/modelos-mas-vendidos`, `/pendientes-impresion`, `/saldos-pendientes`) filtrando registros activos y excluyendo pedidos cancelados según corresponda
  - `features/reportes/`: selector de rango de fechas para clientes frecuentes, ranking de modelos más vendidos y resúmenes accionables de pendientes/saldos (con mockup previo aprobado)
  - Tests: consultas de agregación y filtros de fechas/estados en JUnit
- **Dependencias**: `C-05, C-06`
- **Governance**: BAJO
- **Leer antes**:
  - `knowledge-base/06_funcionalidades.md` §Épica 6
  - `knowledge-base/04_modelo_de_datos.md`
  - `design-system/tokens.css`

### [C-10] `migracion-historica-sheets-csv`
- **Estado**: `[x]` completado (archivado como `2026-12-12-migracion-historica-sheets-csv` — carga única directa en Neon)
- **Scope**: Migración histórica única ejecutada directamente en PostgreSQL de Neon (`holy-base-93467426`) desde `PEDIDOS.xlsx` y `Para Imprimir/`, sin agregar pantalla ni endpoint permanente de importación en `elsistema/`
  - `44` clientes únicos consolidados en `nombre_completo` (`Tía Tita`, `Cinthia`; `Ceci` vs `Cecilia Flores` y `Guada` vs `Guada Mendes` separados), sin teléfono/Instagram obligatorios
  - `61` modelos limpios (Opción A) dados de alta con sus rutas locales reales en `C:\Users\Usuario\Desktop\espiro\para imprimir\...` (`.3mf`/`.stl`, sin `.gcode` ni versiones obsoletas)
  - `69` pedidos (`55 ENTREGADO`, `10 CANCELADO`, `1 REALIZADO`, `1 PENDIENTE_IMPRESION`, `2 SOLICITADO`), `83` productos, `67` trabajos de impresión y `86` pagos con `0` desfasajes financieros (`SUM(pagos_pedido.monto) == pedidos.monto_pagado`)
- **Dependencias**: `C-05`
- **Governance**: ALTO
- **Leer antes**:
  - `knowledge-base/06_funcionalidades.md` §Épica 7
  - `knowledge-base/07_flujos_principales.md` §Flujo 5
  - `knowledge-base/10_preguntas_abiertas.md`
