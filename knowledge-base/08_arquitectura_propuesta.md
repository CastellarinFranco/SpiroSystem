# Arquitectura Propuesta

## Patrones aplicados

| Patrón | Dónde se usa | Por qué |
|---|---|---|
| Arquitectura en capas (`sistemamodelo` TP6) | Backend completo (`controllers`, `services`, `repository`, `entities`, `dto`) | Paridad con el proyecto modelo del usuario y alta mantenibilidad |
| DTO + Mapper explícito | Requests y responses en `/api/v1/**` | Evita exponer entidades JPA directamente y desacopla el contrato REST del esquema DB |
| Soft Delete universal | Todas las entidades + `@SQLRestriction("activo = true")` / filtros explícitos | Garantiza que ningún dato histórico se pierda (`RN-GL-01`) |
| Migraciones versionadas (Flyway) | `elsistema/backend/src/main/resources/db/migration/{common,postgresql}/V*.sql` | Evolución controlada y reproducible sobre Neon con `ddl-auto=validate` |
| Manejo centralizado de errores | `@RestControllerAdvice` (`GlobalExceptionHandler`) | Respuestas HTTP homogéneas para validaciones, duplicados y alertas de excepción |
| Regla con advertencia + override | `PedidoService` (seña, plazo, entrega) | Permite reglas comerciales claras sin bloquear excepciones reales |
| Feature-based frontend | `elsistema/frontend/src/features/*` | Mantiene cada módulo (clientes, pedidos, modelos, reportes, migración) aislado y fácil de mantener |

## Estructura de directorios

```text
SpiroSystem/
├── .env.example
├── .gitignore
├── AGENTS.md
├── CHANGES.md
├── discovery/
├── knowledge-base/
├── design-system/
├── openspec/
├── package.json                 # Dependencias del CLI de Neon (@neon/config, @neon/env)
├── neon.ts                      # Política de branches de Neon
└── elsistema/
    ├── backend/
    │   ├── build.gradle
    │   ├── settings.gradle
    │   └── src/
    │       ├── main/
    │       │   ├── java/com/spirosystem/
    │       │   │   ├── SpiroSystemApplication.java
    │       │   │   ├── config/          # CorsConfig, etc.
    │       │   │   ├── controllers/     # REST Controllers (/api/v1/*)
    │       │   │   ├── dto/             # Request/Response records & DTOs
    │       │   │   ├── entities/        # BaseEntity + Entidades JPA
    │       │   │   ├── enums/           # EstadoPedido, MedioPago, TipoPago, etc.
    │       │   │   ├── exceptions/      # BusinessRuleException, GlobalExceptionHandler
    │       │   │   ├── repository/      # Spring Data JPA repositories
    │       │   │   ├── services/        # Lógica de negocio, reportes e importación CSV
    │       │   │   └── util/            # Helpers de normalización y cálculo de fechas
    │       │   └── resources/
    │       │       ├── application.yml
    │       │       └── db/migration/
    │       │           ├── common/      # V1__init_schema.sql (compatible PostgreSQL + H2)
    │       │           └── postgresql/  # V2__partial_unique_indexes.sql (solo Neon/PostgreSQL)
    │       └── test/java/com/spirosystem/
    └── frontend/
        ├── package.json
        ├── tsconfig.json
        ├── vite.config.ts
        └── src/
            ├── features/
            │   ├── clientes/
            │   ├── modelos/
            │   ├── pedidos/
            │   ├── trabajos/
            │   ├── reportes/
            │   └── migracion/
            ├── pages/
            └── shared/                  # API client, componentes UI, tipos y tokens
```

## Seguridad

- **Autenticación**: No aplica (decisión explícita de proyecto interno monousuario sin login).
- **Autorización**: No aplica (un único operador local).
- **Validación de input**: Bean Validation (`@Valid`, `@NotBlank`, `@DecimalMin`) en DTOs de entrada + validaciones de reglas de negocio y unicidad en servicios + consultas parametrizadas vía Spring Data JPA/JPQL.
- **CORS**: Configurado en `config/CorsConfig.java` permitiendo únicamente el origen del frontend local (`http://localhost:5173`, configurable por env var).
- **Secrets management**: La cadena JDBC, usuario y contraseña de Neon se inyectan exclusivamente por variables de entorno locales (`.env`, ignorado por Git), nunca hardcodeadas en `application.yml` ni en código.

## Variables de entorno

| Variable | Descripción | Ejemplo | Sensible |
|---|---|---|---|
| `DB_URL` | URL JDBC SSL hacia PostgreSQL en Neon | `jdbc:postgresql://ep-xxx.neon.tech/spiro?sslmode=require` | Sí |
| `DB_USERNAME` | Usuario de la base de datos Neon | `spiro_owner` | Sí |
| `DB_PASSWORD` | Contraseña del usuario Neon | `********` | Sí |
| `SERVER_PORT` | Puerto HTTP del backend Spring Boot | `8080` | No |
| `CORS_ALLOWED_ORIGIN` | Origen permitido para la SPA Vite | `http://localhost:5173` | No |
| `VITE_API_BASE_URL` | URL base consumida por el frontend React | `http://localhost:8080/api/v1` | No |
