# Design — project-bootstrap-and-schema (`C-01`)

## Context

SpiroSystem parte de un repositorio con documentación en `knowledge-base/`, sistema de diseño aprobado en `design-system/` (`Mode: system-and-mockups`, `Revision: 1`) y código de referencia en `sistemamodelo/` TP6, pero aún sin `backend/` ni `frontend/`. Ver `proposal.md` para la motivación.

En el entorno local del operador están disponibles **Java 21 LTS (Temurin)** y **Node.js 24 / npm 11**, pero **no** hay Gradle global, Docker ni `psql` instalados.

## Goals / Non-Goals

**Goals:**
- Dejar `backend/` importable y ejecutable en cualquier IDE (VS Code / IntelliJ IDEA) mediante Gradle 8.7 Wrapper sin instalaciones globales adicionales.
- Permitir que `./gradlew.bat test` valide Flyway + `hibernate.ddl-auto=validate` + endpoints base 100% offline en CI/local, manteniendo compatibilidad exacta con PostgreSQL (Neon) en runtime.
- Dejar `frontend/` configurado con React 18 + TypeScript estricto + Vite 6 + Vitest/Testing Library consumiendo los tokens y activos oficiales de `design-system/`.

**Non-Goals:**
- Implementar todavía endpoints o pantallas CRUD de Clientes, Modelos, Pedidos, Pagos, Trabajos o Reportes (`C-02` a `C-10`).
- Conectar o exigir credenciales reales de Neon para ejecutar los tests unitarios/integración locales.

## Decisions

1. **Gradle 8.7 Wrapper copiado desde `sistemamodelo/` TP6**
   - *Decisión*: Incluir `gradlew`, `gradlew.bat` y `gradle/wrapper/*` (Gradle 8.7) dentro de `backend/` junto con `settings.gradle` y `build.gradle`.
   - *Alternativas*: Exigir instalación manual de Gradle en Windows.
   - *Justificación*: Garantiza builds reproducibles desde terminal y apertura inmediata en IntelliJ IDEA / VS Code Java Extension Pack.

2. **Migraciones Flyway separadas en `common` + `postgresql`**
   - *Decisión*: Ubicar el DDL estándar ANSI/PostgreSQL de las 6 tablas en `db/migration/common/V1__init_schema.sql`, y los índices únicos parciales específicos de PostgreSQL (`CREATE UNIQUE INDEX ... WHERE activo = TRUE`) en `db/migration/postgresql/V2__partial_unique_indexes.sql`.
   - *Configuración*:
     - Perfil por defecto (`Neon`): `spring.flyway.locations=classpath:db/migration/common,classpath:db/migration/postgresql` y `spring.jpa.hibernate.ddl-auto=validate`.
     - Perfil `test` (H2 `MODE=PostgreSQL` offline): `spring.flyway.locations=classpath:db/migration/common` y `spring.jpa.hibernate.ddl-auto=validate`.
   - *Alternativas*: Usar solo H2 DDL automático (`ddl-auto=create-drop` en tests) o exigir PostgreSQL/Docker corriendo para cada test.
   - *Justificación*: H2 en modo PostgreSQL no soporta índices únicos parciales con predicado `WHERE`, pero sí valida `V1__init_schema.sql` contra las entidades JPA con `ddl-auto=validate`; además no requiere Docker instalado.

3. **Estructura de paquetes backend (paridad `sistemamodelo/` TP6)**
   - *Decisión*: Paquete raíz `com.spirosystem` con subpaquetes `config`, `controllers`, `dto`, `entities`, `enums`, `exceptions`, `repository`, `services`, `util`.
   - *Entidad base*: `BaseEntity` (`@MappedSuperclass`) con `activo` (`true`), `createdAt`, `updatedAt` y `deletedAt`, usando `@PrePersist`/`@PreUpdate` para timestamps consistentes tanto en Hibernate como en SQL.
   - *Excepciones*: `GlobalExceptionHandler` (`@RestControllerAdvice`) mapeando errores de validación (`400`), no encontrado (`404`), conflicto (`409`) y `BusinessRuleException` (`422` con `ruleCode` y `confirmationField` para advertencias con excepción manual en `C-04`).

4. **Frontend React + TypeScript + Vite conectado a `design-system/`**
   - *Decisión*: `frontend/` con Vite 6 + React 18 + TypeScript 5.9 (`strict: true`), copiando/sincronizando los tokens de `design-system/tokens.css` en `frontend/src/styles/tokens.css` (para que Vite empaquete sin salir de su root) y los logos oficiales en `frontend/public/assets/`.
   - *Testing frontend*: `vitest` + `@testing-library/react` + `@testing-library/jest-dom` + `jsdom`.
   - *Desarrollo local*: `vite.config.ts` con proxy `/api` → `http://localhost:8080` (y `CorsConfig` en Spring Boot permitiendo `http://localhost:5173` para consumo directo vía `VITE_API_BASE_URL`).

## Design Stage (`system-and-mockups`)

- **Decision**: yes (initial AppShell — requerido por `Mode: system-and-mockups` en `design-system/README.md`).
- **Mockup de referencia**: [mockups/app-shell.html](./mockups/app-shell.html) — muestra el encabezado bordó `#4C182E` con acento `#F0BB31`, logo oficial `SPIRO`, barra de navegación de 6 secciones (`Pedidos`, `Clientes`, `Modelos`, `Trabajos`, `Reportes`, `Migración`), badge de estado `API conectada / sin conexión`, y vista inicial limpia del módulo activo con el botón `Eliminar` / estados aprobados en mente.

## Risks / Trade-offs

- **Desincronización entre `V1` (`common`) y `V2` (`postgresql`)** → Mitigación: mantener en `postgresql/` únicamente sintaxis exclusiva de Postgres (índices parciales) y agregar un test unitario que verifique la existencia y sintaxis esperada de ambos archivos SQL.
- **Cold-start de Neon (free tier)** → Mitigación: el primer request tras inactividad puede tardar ~1 s; el indicador de salud del `AppShell` manejará timeout/reintento limpio sin bloquear la interfaz.
- **Duplicación de `tokens.css` en `frontend/src/styles/`** → Mitigación: documentar el origen en comentario de cabecera apuntando a `design-system/tokens.css` como fuente de verdad.
