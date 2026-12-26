# Design — `acceso-compartido-y-despliegue-nube`

## Context

SpiroSystem utiliza Spring Boot 4.2.0 (Java 25, Gradle 9.9.4) en `elsistema/backend`, React + TypeScript + Vite en `elsistema/frontend` y PostgreSQL en Neon (ver motivación y alcance en [proposal.md](./proposal.md) y requisitos observables en [specs/acceso-compartido-auth/spec.md](./specs/acceso-compartido-auth/spec.md) y [specs/despliegue-nube/spec.md](./specs/despliegue-nube/spec.md)). Actualmente `application.yml` escucha en `127.0.0.1:8080`, `CorsConfig` no habilita credenciales, no existe capa de autenticación y la SPA llama a `/api/v1` sin `credentials: 'include'`.

## Design Stage (`system-and-mockups`)

- **Decision**: `yes` (requerido por política `Mode: system-and-mockups` en `design-system/README.md`).
- **Approval**: `approved` (aprobado por el usuario el 2026-12-26).
- **Mockup de referencia**: [mockups/login.html](./mockups/login.html)
- **Lineamientos visuales aplicados**:
  - Paleta oficial de `design-system/tokens.css` (`#4C182E` bordó, `#F0BB31` dorado, `#FAF8F6` canvas cálido, `#22161B` texto carbón) y cero emojis.
  - Iconografía SVG inline minimalista (ojo mostrar/ocultar clave, candado, alerta, salida).
  - Cinco estados previsualizables: ingreso normal, clave incorrecta, bloqueo temporal `429`, aviso de despertar en frío y barra superior autenticada con botón discreto `Cerrar sesión`.

## Goals / Non-Goals

**Goals:**
- Autenticar de forma segura y stateless (24 horas) mediante variables de entorno, sobreviviendo suspensiones por inactividad en Koyeb Free / Render Free.
- Impedir que el backend arranque expuesto (`0.0.0.0` o `app.auth.enabled=true`) sin credenciales ni secreto de firma válidos (*fail-closed*).
- Mantener el flujo local (`127.0.0.1` + `Iniciar SpiroSystem.bat`) y los tests existentes intactos sin romper suites de `WebMvcTest` ni integración H2.
- Hacer que las cookies funcionen como *same-origin* en todos los navegadores mediante proxy en Cloudflare Pages.

**Non-Goals:**
- No agregar `spring-boot-starter-security` completo ni filtros de cadena CSRF/OAuth2.
- No crear tabla de usuarios ni migraciones Flyway.
- No implementar login multiusuario, roles ni recuperación de contraseña.

## Decisions

### 1. Dependencia mínima de criptografía (`spring-security-crypto`)
- **Decisión**: Incorporar únicamente `implementation 'org.springframework.security:spring-security-crypto'` en `elsistema/backend/build.gradle` para contar con `BCryptPasswordEncoder`.
- **Alternativa considerada**: `spring-boot-starter-security`. Se descarta porque introduce autoconfiguración invasiva que altera `WebMvcTest` existentes y agrega complejidad innecesaria para un esquema de clave única compartida.

### 2. Componentes Backend y flujo de autenticación
Se crean las siguientes clases bajo `com.spirosystem`:
- `config/AuthProperties.java`: `@ConfigurationProperties(prefix = "app.auth")` con `enabled`, `passwordHash`, `password`, `tokenSecret`, `cookieSecure`, `cookieName` (`spiro_session`), `sessionTtlSeconds` (`86400`), `trustProxyHeaders`, `maxFailedAttempts` (`5`), `lockoutWindowSeconds` (`900`) y `maxTrackedIps` (`10000`). Incluye validación *fail-closed* al iniciar: si `enabled=true` **o** `server.address` no es loopback (`127.0.0.1`, `localhost`, `::1`), exige (`passwordHash` BCrypt válido **o** `password` no vacío) y `tokenSecret` con longitud ≥ 32 caracteres.
- `services/AuthTokenService.java`: genera y valida tokens compactos `base64url(payload).base64url(hmacSha256(payload, secret))` usando `HmacSHA256` y comparación en tiempo constante (`MessageDigest.isEqual`). El payload JSON incluye `iat` y `exp` (UTC epoch seconds, `+86400s`). Sin estado en memoria: sobrevive reinicios y suspensiones del contenedor.
- `services/LoginRateLimiter.java`: registro acotado por IP (`ConcurrentHashMap` con limpieza periódica y tope de `maxTrackedIps = 10000` entradas) usando `Clock` inyectable para pruebas deterministas. Tras 5 fallos dentro de 15 minutos, bloquea la IP y devuelve el tiempo restante en segundos para `Retry-After`. Un login válido limpia el estado de esa IP.
- `services/AuthService.java`: verifica la clave ingresada (`BCryptPasswordEncoder.matches` si `passwordHash` está configurado; de lo contrario compara SHA-256 en tiempo constante con `MessageDigest.isEqual`), coordina `LoginRateLimiter` y emite/verifica el token vía `AuthTokenService`.
- `config/AuthSessionFilter.java`: `OncePerRequestFilter` de prioridad alta que:
  1. Agrega siempre cabeceras defensivas en `/api/v1/**`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
  2. Permite sin sesión `OPTIONS`, `GET /api/v1/health`, `GET /api/v1/auth/status`, `POST /api/v1/auth/login` y `POST /api/v1/auth/logout`.
  3. Cuando `app.auth.enabled=true`, valida la cookie `spiro_session` para cualquier otro `/api/v1/**`; si falta, venció o la firma es inválida, responde `401` JSON con el formato uniforme `ApiErrorResponse` (`code: "UNAUTHORIZED"`).
- `controllers/AuthController.java` + `dto/AuthLoginRequest.java` + `dto/AuthStatusResponse.java`:
  - `GET /api/v1/auth/status`: devuelve `{ authEnabled, authenticated, expiresAt }`.
  - `POST /api/v1/auth/login`: extrae IP del cliente (`CF-Connecting-IP` o primer valor válido de `X-Forwarded-For` solo cuando `trustProxyHeaders=true`, caso contrario `request.getRemoteAddr()`), verifica rate limit (`429` + `Retry-After` con `code: "TOO_MANY_ATTEMPTS"`), valida clave (`401` + `code: "INVALID_CREDENTIALS"` con intentos restantes) y emite cookie `ResponseCookie` (`HttpOnly`, `Path=/`, `SameSite=Lax`, `Max-Age=86400`, `Secure` según `cookieSecure`).
  - `POST /api/v1/auth/logout`: devuelve cookie vacía con `Max-Age=0` y HTTP `200`.

### 3. Endurecimiento de `CorsConfig.java`, `application.yml` y tests existentes
- `application.yml`:
  - `server.port: ${PORT:${SERVER_PORT:8080}}` (Koyeb y Render inyectan `PORT`).
  - `server.address: ${SERVER_ADDRESS:127.0.0.1}`.
  - Sección `app.auth.*` con `enabled: ${APP_AUTH_ENABLED:false}`, `cookie-secure: ${APP_AUTH_COOKIE_SECURE:false}`, `trust-proxy-headers: ${APP_AUTH_TRUST_PROXY_HEADERS:false}`.
- `application-local.yml`: fija explícitamente `app.auth.enabled: false` para garantizar acceso directo local.
- `application-test.yml`: fija explícitamente `app.auth.enabled: false` para que las suites existentes sigan pasando sin cambios; los nuevos tests de autenticación habilitan `app.auth.enabled=true` explícitamente mediante `@TestPropertySource` o instancia directa.
- `CorsConfig.java`: agrega `.allowCredentials(true)` y lanza excepción al arrancar si `app.auth.enabled=true` y `CORS_ALLOWED_ORIGIN` incluye `*`.

### 4. Contenedor Docker Java 25 (Koyeb Free / Render Free)
- `elsistema/backend/Dockerfile` multi-stage:
  - Build: `eclipse-temurin:25-jdk` ejecutando `./gradlew --no-daemon bootJar -x test`.
  - Runtime: `eclipse-temurin:25-jre` con usuario no-root (`appuser`), `ENV SERVER_ADDRESS=0.0.0.0 APP_AUTH_ENABLED=true APP_AUTH_COOKIE_SECURE=true APP_AUTH_TRUST_PROXY_HEADERS=true` y `ENTRYPOINT` con `java -XX:+UseContainerSupport -XX:MaxRAMPercentage=70.0 -XX:+ExitOnOutOfMemoryError -jar /app/app.jar`.
- `elsistema/backend/.dockerignore`: excluye `.env*`, `.neon`, `build/`, `.gradle/`, `*.log` y secretos locales.

### 5. Proxy same-origin en Cloudflare Pages y Frontend Auth
- `elsistema/frontend/functions/api/[[path]].ts`: Cloudflare Pages Function que reenvía `/api/*` hacia `${env.BACKEND_ORIGIN}/api/...` (validando que `BACKEND_ORIGIN` exista y sea URL `https://` o `http://`; si falta responde `502` JSON), filtra cabeceras *hop-by-hop* (`host`, `connection`, `content-length`, etc.), propaga `CF-Connecting-IP` y `X-Forwarded-For`, y reenvía intactas las cabeceras `Set-Cookie`.
- `elsistema/frontend/public/_headers`: aplica `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: strict-origin-when-cross-origin`.
- Frontend `src/shared/api/client.ts`:
  - Incluye `credentials: 'include'` en todas las peticiones.
  - Agrega suscripción `onUnauthorized(listener)` disparada ante respuestas `401` (excepto en `/auth/login`).
- Frontend `src/features/auth/`:
  - `authApi.ts`: `fetchAuthStatus`, `loginWithPassword`, `logoutSession` con timeout de `65000 ms` para tolerar el arranque en frío de Koyeb/Render.
  - `LoginScreen.tsx` + `LoginScreen.css`: implementa fielmente [mockups/login.html](./mockups/login.html), mostrando el aviso *"Despertando el servidor en la nube..."* si la petición supera `3000 ms`.
- `src/App.tsx`: consulta `GET /api/v1/auth/status` al iniciar; si `authEnabled && !authenticated` renderiza `<LoginScreen />`; en caso contrario renderiza `<AppShell authEnabled={authEnabled} onLogout={...} />`.
- `src/shared/layout/AppShell.tsx`: agrega botón discreto `Cerrar sesión` únicamente cuando `authEnabled === true`.

## Risks / Trade-offs

- **[Arranque en frío en planes gratuitos de Koyeb (1 h) / Render (15 min)]** → El frontend eleva el timeout de auth a 65 s y muestra aviso de despertar tras 3 s; al usar cookie firmada stateless, la sesión de 24 h NO se pierde al dormir.
- **[Rate limiter en memoria se reinicia cuando el contenedor se duerme]** → Se mitiga combinando una clave larga y aleatoria (16+ caracteres) con hash BCrypt y el bloqueo de 5 intentos/15 min mientras el contenedor está activo. En un taller de 2 personas es un equilibrio adecuado sin sumar Redis ni costos.
- **[`X-Forwarded-For` falsificable si alguien pega directo al backend en Koyeb/Render]** → Se mitiga priorizando `CF-Connecting-IP` cuando llega por Cloudflare y documentando que `APP_AUTH_TRUST_PROXY_HEADERS` solo debe activarse detrás del proxy; el impacto se acota además a la clave fuerte y al límite de tabla en memoria.
- **[Rutas locales `ruta_archivo_local` de modelos 3D]** → Desde la PC de la compañera esas rutas `C:\...` no existirán localmente; se documenta como comportamiento esperado (solo los enlaces de Drive/MakerWorld son accesibles remotamente).

## Migration Plan

1. Implementar y verificar localmente con `/opsx:apply` (sin tocar la base Neon ni esquemas Flyway).
2. Generar hash BCrypt y `AUTH_TOKEN_SECRET` (≥ 32 chars aleatorios) localmente sin commitearlos.
3. Desplegar `elsistema/backend` en Koyeb Free (o Render Free) cargando las variables privadas (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `APP_AUTH_PASSWORD_HASH`, `AUTH_TOKEN_SECRET`, `CORS_ALLOWED_ORIGIN`).
4. Desplegar `elsistema/frontend` en Cloudflare Pages (directorio raíz `elsistema/frontend`, build `npm run build`, output `dist`, variable `BACKEND_ORIGIN`).
5. **Rollback**: eliminar el servicio en Koyeb/Cloudflare Pages o revertir el commit; al no existir migraciones Flyway, la base de datos Neon permanece intacta.
