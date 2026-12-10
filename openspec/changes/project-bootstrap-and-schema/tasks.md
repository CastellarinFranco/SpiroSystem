# Tasks — project-bootstrap-and-schema (`C-01`)

## 1. Scaffolding del backend y entorno

- [x] 1.1 Copiar el Gradle 8.7 Wrapper (`gradlew`, `gradlew.bat`, `gradle/wrapper/*`) desde `sistemamodelo/` TP6, crear `backend/settings.gradle`, `backend/build.gradle` (Java 21, Spring Boot 3.2.5, Lombok, JPA, Validation, Flyway, PostgreSQL driver, H2 en `testImplementation`) y `SpiroSystemApplication.java`, verificando que `./gradlew.bat tasks` ejecuta sin errores
- [x] 1.2 Crear `backend/src/main/resources/application.yml` (credenciales por env vars `DB_URL`/`DB_USERNAME`/`DB_PASSWORD`, `ddl-auto: validate`, `flyway.locations: classpath:db/migration/common,classpath:db/migration/postgresql`), `backend/src/test/resources/application-test.yml` (H2 `MODE=PostgreSQL` + `flyway.locations: classpath:db/migration/common`) y `.env.example` en la raíz del repo, verificando que no existen secretos hardcodeados

## 2. Esquema Flyway y entidad base de auditoría

- [x] 2.1 Escribir `backend/src/main/resources/db/migration/common/V1__init_schema.sql` con las 6 tablas (`clientes`, `modelos`, `pedidos`, `pedido_productos`, `pagos_pedido`, `trabajos_impresion`), columnas de baja lógica (`activo`, `created_at`, `updated_at`, `deleted_at`), `ON DELETE RESTRICT` y sin `IMPRESORAS` ni estado `FALLIDO`, más `backend/src/main/resources/db/migration/postgresql/V2__partial_unique_indexes.sql` con índices únicos parciales (`WHERE activo = TRUE`)
- [x] 2.2 Implementar `BaseEntity` (`@MappedSuperclass`) con los campos de baja lógica y verificar mediante tests de integración (`SchemaValidationTest`) que Flyway + `ddl-auto=validate` arrancan sin errores en perfil `test` y que `V2__partial_unique_indexes.sql` contiene los índices parciales esperados

## 3. Healthcheck, CORS y manejo centralizado de errores (TDD)

- [x] 3.1 Implementar `HealthController` (`GET /api/v1/health`) y `CorsConfig` (`CORS_ALLOWED_ORIGIN`, default `http://localhost:5173`), verificando con tests MockMvc (`HealthControllerTest`) HTTP 200 `{ status: "UP", service: "spiro-system" }` y cabeceras CORS permitidas
- [x] 3.2 Implementar `ApiErrorResponse`, `BusinessRuleException` (con `ruleCode` y `confirmationField`) y `GlobalExceptionHandler` (`@RestControllerAdvice`), verificando con tests MockMvc (`GlobalExceptionHandlerTest`) respuestas uniformes HTTP 400 (`@Valid`), 404, 409 y 422

## 4. Scaffolding del frontend React + TypeScript + Vite

- [x] 4.1 Inicializar `frontend/package.json` (React 18, TypeScript 5.9 estricto, Vite 6, Vitest, Testing Library, jsdom), `tsconfig.json`, `vite.config.ts` (proxy `/api` → `http://localhost:8080`) y ejecutar `npm install` verificando instalación limpia sin `any`
- [x] 4.2 Copiar `tokens.css` desde `design-system/` a `frontend/src/styles/tokens.css` y activos oficiales a `frontend/public/assets/`, implementar `AppShell` (header `#4C182E` + barra `#F0BB31`, logo `SPIRO`, 6 pestañas de navegación, estado `API conectada` / `API sin conexión` consultando `/api/v1/health`, cero emojis) y verificar mediante tests Vitest (`AppShell.test.tsx`) + `npm run build`

## 5. Verificación integral y guía para el IDE

- [x] 5.1 Ejecutar `./gradlew.bat test` en `backend/`, `npm test` y `npm run build` en `frontend/`, y `openspec validate project-bootstrap-and-schema --strict` confirmando todo en verde sin código fuente pendiente ni secretos sin ignorar
