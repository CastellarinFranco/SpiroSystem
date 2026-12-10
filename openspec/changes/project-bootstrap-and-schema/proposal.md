# Proposal

## Why

SpiroSystem ya completó su fundación documental, su sistema de diseño aprobado (`#4C182E` + `#F0BB31`) y su roadmap (`CHANGES.md`). Para comenzar a escribir código fuente real (`backend/src/` y `frontend/src/`) y poder abrir e inspeccionar el proyecto en el IDE desde el primer día, hace falta crear la estructura base del monorepo, el esquema relacional inicial en PostgreSQL con Flyway y la carcasa visual de la SPA en React.

## What Changes

- Crea el módulo `backend/` con Java 21, Gradle 8.7 Wrapper, Spring Boot 3.2.5 (`web`, `data-jpa`, `validation`, `test`), Lombok 1.18.38, PostgreSQL driver y Flyway, replicando la arquitectura en capas de `sistemamodelo/` TP6 bajo `com.spirosystem.*`.
- Configura infraestructura transversal del backend: endpoint `GET /api/v1/health`, `CorsConfig`, `GlobalExceptionHandler` (respuestas JSON uniformes + soporte de advertencias de negocio `BusinessRuleException`), `BaseEntity` con auditoría/baja lógica universal y plantilla `.env.example` para credenciales de Neon.
- Define las migraciones Flyway (`common/V1__init_schema.sql` y `postgresql/V2__partial_unique_indexes.sql`) con las 6 tablas del dominio (`clientes`, `modelos`, `pedidos`, `pedido_productos`, `pagos_pedido`, `trabajos_impresion`), integridad `ON DELETE RESTRICT`, columnas de baja lógica (`activo`, `created_at`, `updated_at`, `deleted_at`) y sin las entidades/estados excluidos (`IMPRESORAS`, `FALLIDO`).
- Crea el módulo `frontend/` con React 18 + TypeScript estricto + Vite 6 + Vitest/Testing Library, importando `design-system/tokens.css` y activos oficiales de Spiro para montar el `AppShell` responsivo conectado a `/api/v1/health`.

## Capabilities

### New Capabilities
- `project-bootstrap`: Arranque del servicio Spring Boot, healthcheck REST, configuración CORS, manejo centralizado de excepciones y gestión de variables de entorno sin secretos versionados.
- `database-schema`: Esquema relacional inicial de 6 tablas con baja lógica universal, restricciones de integridad referencial, migraciones Flyway multi-entorno (`common` + `postgresql`) y validación `hibernate.ddl-auto=validate`.
- `frontend-app-shell`: Shell visual principal en React + TypeScript + Vite con identidad oficial de Spiro, navegación hacia los 6 módulos operativos, indicador de estado del backend y compilación estricta.

### Modified Capabilities

<!-- Sin capacidades previas modificadas: es el primer change del proyecto. -->

## Impact

- **Archivos nuevos**: `backend/` (`build.gradle`, `gradlew*`, `gradle/wrapper/`, `src/main/`, `src/test/`), `frontend/` (`package.json`, `tsconfig.json`, `vite.config.ts`, `public/assets/`, `src/`), y `.env.example` en raíz.
- **Sistemas afectados**: Ningún código de negocio previo alterado. La suite de tests local correrá 100% offline sin requerir Docker ni conexión activa a Neon, manteniendo paridad exacta de esquema al conectar Neon en ejecución real.
- **Referencias**: [CHANGES.md](../../../CHANGES.md) (`[C-01]`), [02_descripcion_general.md](../../../knowledge-base/02_descripcion_general.md), [04_modelo_de_datos.md](../../../knowledge-base/04_modelo_de_datos.md), [08_arquitectura_propuesta.md](../../../knowledge-base/08_arquitectura_propuesta.md), [design-system/README.md](../../../design-system/README.md).
