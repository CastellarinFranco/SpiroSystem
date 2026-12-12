<!-- active-stack:agent-instruction -->
# SpiroSystem — Instrucciones para Agentes

SpiroSystem centraliza clientes, pedidos multi-producto, pagos/señas, biblioteca de modelos con bitácora técnica, trabajos de impresión y reportes en una SPA React + TypeScript conectada a una API REST Spring Boot 4.2.0 (Java 25, Gradle 9.9.4, Lombok 1.18.48, JPA/Hibernate, Flyway) respaldada por PostgreSQL en Neon (free tier). Todo el sistema aplica baja lógica universal, reglas comerciales con excepción manual explícita y excluye de forma definitiva la gestión de impresoras y la autenticación multiusuario.

## Stack Tecnológico

| Capa | Tecnologías | Versión mínima |
|---|---|---|
| Lenguaje Backend | Java | 25 |
| Framework Backend | Spring Boot (`web`, `data-jpa`, `validation`, `flyway`, `test`) | 4.2.0 |
| ORM / Persistencia | Hibernate ORM + Jakarta Persistence (JPA) | Hibernate 6.4+ / JPA 3.1 |
| Utilidades Java | Lombok | 1.18.48 |
| Build Backend | Gradle | 9.9.4 |
| Migraciones DB | Flyway (`spring-boot-starter-flyway`, `flyway-database-postgresql`) | Gestionada por Boot 4.2.0 |
| Base de datos | PostgreSQL (Neon managed free tier) + PostgreSQL JDBC Driver | PostgreSQL 16+ / Driver 42.7.3 |
| Frontend | React + TypeScript + Vite (`npm`) | React 18+ / TypeScript 5.9+ / Vite 7.3+ |
| Testing | JUnit 5 + Spring Boot Test (`webmvc-test`) + Vitest / Testing Library | JUnit 5 / Boot 4.2.0 |
| Especificación | OpenSpec (flujo `spec-driven`) | CLI 2.3.0 |

## Base de Conocimiento

| Archivo | Contenido |
|---|---|
| [knowledge-base/README.md](knowledge-base/README.md) | Índice navegable, quick start y resumen ejecutivo |
| [knowledge-base/01_vision_y_objetivos.md](knowledge-base/01_vision_y_objetivos.md) | Propósito, alcance v1.0, backlog v2, exclusiones definitivas y métricas |
| [knowledge-base/02_descripcion_general.md](knowledge-base/02_descripcion_general.md) | Stack, arquitectura general, integraciones externas y resumen API REST |
| [knowledge-base/03_actores_y_roles.md](knowledge-base/03_actores_y_roles.md) | Operador único interno, matriz de permisos con baja lógica y ausencia de login |
| [knowledge-base/04_modelo_de_datos.md](knowledge-base/04_modelo_de_datos.md) | Dominios, ERD, 6 tablas PostgreSQL, constraints e índices parciales |
| [knowledge-base/05_reglas_de_negocio.md](knowledge-base/05_reglas_de_negocio.md) | Reglas codificadas `RN-*` (flexibilidad, excepciones, bitácora y baja lógica) |
| [knowledge-base/06_funcionalidades.md](knowledge-base/06_funcionalidades.md) | 7 épicas y 13 historias de usuario (`US-001` a `US-013`) |
| [knowledge-base/07_flujos_principales.md](knowledge-base/07_flujos_principales.md) | 5 flujos extremo a extremo y manejo de errores |
| [knowledge-base/08_arquitectura_propuesta.md](knowledge-base/08_arquitectura_propuesta.md) | Patrones TP6, estructura de carpetas, seguridad y variables de entorno |
| [knowledge-base/09_decisiones_y_supuestos.md](knowledge-base/09_decisiones_y_supuestos.md) | Decisiones `DD-01..09` y supuestos `SU-01..04` |
| [knowledge-base/10_preguntas_abiertas.md](knowledge-base/10_preguntas_abiertas.md) | Inconsistencias resueltas y preguntas abiertas priorizadas |

> **Atención antes de `C-10`**: [knowledge-base/10_preguntas_abiertas.md](knowledge-base/10_preguntas_abiertas.md) registra una pregunta abierta de prioridad **Alta** (consolidación de apodos repetidos o ambiguos del CSV histórico de Google Sheets) que debe validarse con el operador durante el *dry-run* de `C-10`.

## Skills Disponibles

| Agente | Rol | Skills que carga |
|---|---|---|
| Orquestación / OpenSpec | Coordinación y ciclo SDD (`propose`, `apply`, `archive`) | `active-orchestrator`, `openspec-explore`, `openspec-propose`, `openspec-apply-change`, `openspec-update-change`, `openspec-sync-specs`, `openspec-archive-change` |
| Frontend / UI | Sistema de diseño, mockups y pulido visual (`system-and-mockups`) | `design-system`, `emil-design-eng`, `design-taste-frontend-v1` |
| Fundación / Documentación | KB, roadmap, reglas y skills | `discovery-research`, `kb-creator`, `roadmap-generator`, `agent-instruction`, `find-skills`, `skill-registry` |

> Los compact rules de cada skill los resuelve el orquestador desde `.atl/skill-registry.md` (generado por `skill-registry`; no versionado — no está en el repo).

## Roadmap de Changes

- **Índice completo**: [CHANGES.md](CHANGES.md) — **10 changes** (`C-01` a `C-10`) organizados en **5 fases** con **4 gates de paralelismo**.
- **Camino crítico (6 changes)**: `C-01 → C-02 → C-04 → C-05 → C-08 → C-10*`.
- **Estado actual del roadmap**: `C-01` a `C-10` completados y archivados (`10/10` — `elsistema/backend/`, `elsistema/frontend/` y migración histórica única ejecutada directamente en Neon).
- **Seguimiento de tareas**: local en [CHANGES.md](CHANGES.md) y `.active-stack/roadmap.json` (`mode: "local"`).
- **Política visual**: [design-system/README.md](design-system/README.md) (`Mode: system-and-mockups`, `Revision: 1`, `Approval: approved`).

## Reglas Duras (específicas del proyecto)

> Reglas globales ya definidas en el archivo global de instrucciones del cliente activo (orquestador OPSX, governance, TDD, engram, gate `design-mockups`): el proyecto las hereda. Acá viven solo las reglas **específicas de este proyecto** + las universales que el global no cubra.

1. **Java 25 + Spring Boot 4.2.0 (capas TP6):** NUNCA exponer entidades JPA en controllers → usar DTOs de entrada/salida con `@Valid`, `@RestControllerAdvice` para respuestas de error uniformes e inyección por constructor (`@RequiredArgsConstructor`).
2. **Flyway + Neon PostgreSQL:** NUNCA habilitar `ddl-auto=update` ni commitear `.env` o credenciales → mantener `spring.jpa.hibernate.ddl-auto=validate` y versionar todo cambio de esquema en `elsistema/backend/src/main/resources/db/migration/common/` o `postgresql/` (`V{N}__descripcion.sql`).
3. **Baja lógica universal:** NUNCA ejecutar `DELETE` físico en código o repositorios → marcar `activo = FALSE` / `deleted_at` y filtrar `activo = TRUE` en consultas operativas (en la UI el botón se etiqueta `Eliminar` y los pedidos cancelados muestran `Cancelado` en rojo).
4. **Reglas comerciales flexibles y sin `FALLIDO`:** NUNCA trasladar como `CHECK` SQL bloqueantes la seña ≥ 50%, ventana 7–30 días (`+14 días` editable) ni entrega saldada → validarlas en `PedidoService` con advertencia y confirmación explícita (`excepcion_*`); `trabajos_impresion` usa únicamente `PENDIENTE`, `IMPRIMIENDO` e `IMPRESO`.
5. **Frontend React + TypeScript + Vite:** NUNCA usar `any`, emojis ni inventar paletas fuera de marca → mantener TypeScript estricto, importar tokens oficiales de `design-system/tokens.css` (`#4C182E` / `#F0BB31` y estados aprobados: amarillo `#F0BB31` translúcido en `Solicitado`/`Excepción aplicada`, violeta en `Pendiente de impresión`/`Imprimiendo`, rojo en `Cancelado`) y respetar el gate `system-and-mockups` antes de cada cambio visual.
6. **Flujo Git y OpenSpec:** NUNCA ejecutar `git commit` ni `git push` sin autorización explícita del usuario → usar Conventional Commits y seguir el ciclo OpenSpec por cada change de [CHANGES.md](CHANGES.md).

## Flujo de Trabajo

1. Verificar dependencias e ítem elegible en [CHANGES.md](CHANGES.md).
2. Leer los archivos indicados en `Leer antes` dentro de `knowledge-base/` y respetar [design-system/README.md](design-system/README.md) si el change toca UI.
3. Proponer el change con OpenSpec (`/opsx:propose`) definiendo `proposal.md`, `specs/`, `design.md` (con mockup previo si es visual) y `tasks.md`.
4. Implementar con `/opsx:apply` siguiendo TDD estricto y las reglas duras de este archivo.
5. Archivar con `/opsx:archive` y marcar `[x]` en [CHANGES.md](CHANGES.md) al completar la verificación.
<!-- /active-stack:agent-instruction -->
