# Tasks — `acceso-compartido-y-despliegue-nube`

> **Compuerta previa obligatoria:** antes de iniciar `/opsx:apply`, confirmar aprobación humana del diseño de autenticación (dominio `CRITICAL`) y del mockup [mockups/login.html](./mockups/login.html) (`Approval: approved` en `design.md`). Aplicar Strict TDD en cada tarea de lógica.

## 1. Backend — Dependencias, configuración y validación fail-closed

- [x] 1.1 Agregar únicamente `implementation 'org.springframework.security:spring-security-crypto'` en `elsistema/backend/build.gradle` (sin `spring-boot-starter-security`) y verificar que `./gradlew compileJava compileTestJava` compila correctamente.
- [x] 1.2 Actualizar `application.yml` (`server.port: ${PORT:${SERVER_PORT:8080}}` y propiedades `app.auth.*` con defaults seguros en loopback), fijar `app.auth.enabled: false` en `application-local.yml` y `application-test.yml`, y verificar que los tests existentes siguen en verde.
- [x] 1.3 Implementar `AuthProperties` con validación *fail-closed* al arrancar (exigir `passwordHash` BCrypt o `password` no vacío y `tokenSecret` >= 32 chars cuando `enabled=true` o `server.address` no sea loopback) y cubrir con tests unitarios (`AuthPropertiesTest`) los casos válido, secreto corto, clave faltante y exposición en `0.0.0.0`.
- [x] 1.4 Actualizar `CorsConfig` para habilitar `allowCredentials(true)` y rechazar wildcard `*` cuando `app.auth.enabled=true`, agregando tests en `CorsConfigTest` para orígenes válidos, credenciales habilitadas y rechazo de `*`.

## 2. Backend — Token HMAC-SHA256, verificación de clave y rate limiter

- [x] 2.1 Implementar `AuthTokenService` (emisión y verificación stateless `base64url(payload).base64url(hmacSha256)` con `MessageDigest.isEqual` y vigencia de 24 h / `86400 s` usando `Clock` inyectable) y verificar con `AuthTokenServiceTest` token válido, reinicio con el mismo secreto, firma alterada, secreto distinto y expiración.
- [x] 2.2 Implementar `LoginRateLimiter` por IP (5 fallos en ventana de 15 min, `Retry-After` en segundos, limpieza de éxito y tope de `10000` entradas en memoria) y verificar con `LoginRateLimiterTest` los casos de bloqueo, desbloqueo tras vencer ventana, reset por login exitoso y cota máxima de entradas.
- [x] 2.3 Implementar `AuthService` (verificación contra `BCryptPasswordEncoder` si existe `passwordHash` o digest SHA-256 en tiempo constante si existe `password`, coordinación con `LoginRateLimiter` y `AuthTokenService`) y verificar con `AuthServiceTest` clave válida, clave inválida, bloqueo `429` y ausencia de secretos en errores.

## 3. Backend — Filtro de sesión, endpoints `/api/v1/auth/*` y cabeceras HTTP

- [x] 3.1 Implementar `AuthSessionFilter` (`OncePerRequestFilter`) emitiendo siempre cabeceras defensivas (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store` en `/api/v1/**`), permitiendo públicos `OPTIONS`, `GET /api/v1/health`, `/api/v1/auth/status`, `/api/v1/auth/login` y `/api/v1/auth/logout`, y devolviendo `401` JSON uniforme en el resto cuando `app.auth.enabled=true`; verificar con tests unitarios/WebMvc.
- [x] 3.2 Crear DTOs `AuthLoginRequest` / `AuthStatusResponse` y `AuthController` (`GET /api/v1/auth/status`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`) con cookie `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=86400`, `Secure` configurable y resolución de IP respetando `trustProxyHeaders`; verificar con `AuthControllerTest` (`200`, `401`, `429` con `Retry-After`, logout con `Max-Age=0` y acceso a rutas protegidas con y sin cookie).
- [x] 3.3 Ejecutar un test de integración con `app.auth.enabled=true` verificando el flujo completo: `GET /api/v1/pedidos` -> `401`, `POST /api/v1/auth/login` -> `200` + `Set-Cookie`, `GET /api/v1/pedidos` con cookie -> `200`, `GET /api/v1/health` sin cookie -> `200`, y `POST /api/v1/auth/logout` -> cookie invalidada.

## 4. Frontend — API de auth, manejo de `401`, `<LoginScreen />` y `Cerrar sesión`

- [x] 4.1 Actualizar `elsistema/frontend/src/shared/api/client.ts` para enviar `credentials: 'include'` y exponer `onUnauthorized(listener)` ante respuestas `401` (excluyendo `/auth/login`); verificar con tests unitarios en Vitest.
- [x] 4.2 Crear `elsistema/frontend/src/features/auth/authApi.ts` (`fetchAuthStatus`, `loginWithPassword`, `logoutSession` con timeout de `65000 ms`) y verificar con tests en Vitest el mapeo de respuestas `200`, `401`, `429` (`Retry-After`) y timeout.
- [x] 4.3 Implementar `LoginScreen.tsx` y `LoginScreen.css` siguiendo `design-system/tokens.css` y [mockups/login.html](./mockups/login.html) (0 emojis, mostrar/ocultar clave, error, bloqueo `429` y aviso de despertar en frío tras `3000 ms`), verificando con `LoginScreen.test.tsx` todos los estados y accesibilidad básica.
- [x] 4.4 Integrar el chequeo inicial de `auth/status` en `App.tsx` (volviendo a `<LoginScreen />` si llega `401` durante el uso) y agregar el botón discreto `Cerrar sesión` en `AppShell.tsx` / `AppShell.css` visible solo cuando `authEnabled === true`; verificar con tests en `App.test.tsx` / `AppShell` (modo auth deshabilitado, no autenticado, autenticado y logout).

## 5. Empaquetado Cloud y documentación sin secretos

- [x] 5.1 Crear `elsistema/backend/Dockerfile` multi-stage Java 25 (build `eclipse-temurin:25-jdk`, runtime `eclipse-temurin:25-jre` no-root, `SERVER_ADDRESS=0.0.0.0`, `APP_AUTH_ENABLED=true`, `APP_AUTH_COOKIE_SECURE=true`, `APP_AUTH_TRUST_PROXY_HEADERS=true` y flags JVM para 512 MB) y `elsistema/backend/.dockerignore` excluyendo `.env*`, `.neon`, logs y `build/`; verificar sintaxis y build local si Docker está disponible.
- [x] 5.2 Crear `elsistema/frontend/functions/api/[[path]].ts` (proxy same-origin hacia `env.BACKEND_ORIGIN` preservando `Cookie`, `Set-Cookie`, `CF-Connecting-IP` / `X-Forwarded-For` y devolviendo `502` JSON si falta `BACKEND_ORIGIN`) y `elsistema/frontend/public/_headers` con cabeceras defensivas; verificar con test unitario de la función proxy en Vitest o verificación de tipos TypeScript.
- [x] 5.3 Actualizar `.env.example` con placeholders seguros de todas las variables nuevas (sin valores reales) y agregar en `README.md` la guía paso a paso de despliegue gratuito (generación de hash BCrypt y secreto, Koyeb Free / Render Free, Cloudflare Pages y Neon) más la advertencia sobre `ruta_archivo_local` en acceso remoto; verificar que no se incluyan secretos reales en el diff.

## 6. Verificación integral

- [x] 6.1 Ejecutar `.\gradlew.bat test` en `elsistema/backend`, `npm test -- --run` y `npm run build` en `elsistema/frontend`, y confirmar que todas las suites y el build de producción pasan sin errores ni tipos `any`.
- [x] 6.2 Realizar prueba de humo local con auth deshabilitada (flujo loopback directo idéntico al actual) y con auth habilitada (verificando bloqueo `401`, login `200`, sesión persistente tras reinicio con el mismo `AUTH_TOKEN_SECRET`, logout y bloqueo `429`), registrando el resultado.

## Workflow follow-up

- Revisar el diff completo y solicitar confirmación explícita del usuario antes de cualquier `git commit` o `git push`.
- Una vez implementado y verificado, archivar el change con `/opsx:archive` para sincronizar `acceso-compartido-auth` y `despliegue-nube` en `openspec/specs/`.
