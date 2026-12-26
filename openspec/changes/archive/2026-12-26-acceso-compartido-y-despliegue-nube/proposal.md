# Proposal — `acceso-compartido-y-despliegue-nube`

## Why

SpiroSystem hoy corre únicamente en `localhost` (requiriendo Java 25, Node.js, clonado manual del repositorio y credenciales `.env` en cada computadora). Para que la compañera de trabajo de Franco —y Franco desde cualquier dispositivo, incluso con su PC apagada— pueda operar el sistema en línea sin costo mensual, se necesita desplegar la SPA en **Cloudflare Pages** y la API en **Koyeb Free** (o **Render Free** como alternativa equivalente con el mismo `Dockerfile`) conectados a la base **Neon PostgreSQL** existente. Al mismo tiempo, el repositorio en GitHub permanecerá **público** como muestra de proyecto, por lo que es indispensable proteger todos los datos operativos detrás de una clave única compartida validada exclusivamente en el servidor, sin exponer ningún secreto en el código ni en el frontend y con defensa activa contra fuerza bruta.

## What Changes

- **Autenticación por clave compartida stateless (Backend `elsistema/backend`)**:
  - Sesión stateless de **24 horas** mediante cookie `spiro_session` (`HttpOnly`, `SameSite=Lax`, `Max-Age=86400`, `Secure` en producción) firmada con **HMAC-SHA256** usando `AUTH_TOKEN_SECRET`. Al no depender de memoria del servidor, la sesión **sobrevive** a suspensiones y reinicios por inactividad en Koyeb Free (1 h) o Render Free (15 min).
  - Verificación de contraseña exclusivamente contra variables de entorno privadas: `APP_AUTH_PASSWORD_HASH` (BCrypt vía `spring-security-crypto`) o `APP_AUTH_PASSWORD` (comparación en tiempo constante con digest SHA-256 y `MessageDigest.isEqual`). Ninguna clave ni secreto se almacena en el repositorio ni en el frontend.
  - Validación *fail-closed* al arrancar: si `app.auth.enabled=true` **o** si `server.address` no es loopback (por ejemplo `0.0.0.0` en contenedor), el backend rehúsa iniciar sin contraseña válida y sin `AUTH_TOKEN_SECRET` de al menos 32 caracteres. En desarrollo local loopback (`127.0.0.1` mediante `Iniciar SpiroSystem.bat`), `app.auth.enabled` queda en `false` por defecto para ingresar directo sin romper el flujo local.
  - Nuevos endpoints bajo `/api/v1/auth`: `GET /api/v1/auth/status`, `POST /api/v1/auth/login` y `POST /api/v1/auth/logout`.
  - Protección de rutas: cuando la autenticación está habilitada, cualquier petición a `/api/v1/**` (excepto `GET /api/v1/health`, `GET /api/v1/auth/status`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout` y preflight `OPTIONS`) responde `401 UNAUTHORIZED` sin sesión válida.
  - Protección contra fuerza bruta: máximo **5 intentos fallidos por IP en ventana de 15 minutos**, respondiendo `429 TOO_MANY_ATTEMPTS` con cabecera `Retry-After` y manteniendo una tabla de IPs en memoria acotada (máximo 10.000 entradas) para evitar OOM en planes de 512 MB.
  - Cabeceras de seguridad HTTP (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` en `/api/v1/**`) y endurecimiento de CORS (`allowCredentials(true)` rechazando wildcard `*`).
- **Empaquetado Cloud gratuito (`elsistema/backend` y `elsistema/frontend`)**:
  - `elsistema/backend/Dockerfile` multi-stage para **Java 25** (`eclipse-temurin:25-jdk` build → `eclipse-temurin:25-jre` runtime no-root) con límites de memoria seguros para **512 MB RAM** (`-XX:+UseContainerSupport -XX:MaxRAMPercentage=70.0 -XX:+ExitOnOutOfMemoryError`), bind `SERVER_ADDRESS=0.0.0.0`, `APP_AUTH_ENABLED=true` y `APP_AUTH_COOKIE_SECURE=true`, más `elsistema/backend/.dockerignore`.
  - Soporte de puerto dinámico `${PORT:${SERVER_PORT:8080}}` en `application.yml` para compatibilidad directa con Koyeb y Render.
  - Cloudflare Pages Function de proxy inverso same-origin en `elsistema/frontend/functions/api/[[path]].ts` que reenvía `/api/*` hacia `env.BACKEND_ORIGIN` preservando `Cookie`, `Set-Cookie` e IP de cliente (`CF-Connecting-IP` / `X-Forwarded-For`), evitando bloqueos de cookies de terceros en Chrome, Safari, iOS y Brave.
  - Archivo `elsistema/frontend/public/_headers` con cabeceras de seguridad para la SPA estática.
- **Puerta de acceso y UX de despertar en frío (Frontend `elsistema/frontend`)**:
  - Pantalla `<LoginScreen />` respetando `design-system/tokens.css` (`#4C182E` / `#F0BB31`, logo oficial de Spiro, sin emojis): campo de contraseña con botón mostrar/ocultar, mensajes claros para clave incorrecta y bloqueo temporal `429`, y aviso de despertar del servidor en frío si el pedido supera los 3 segundos (con timeout de 65 segundos).
  - Actualización de `shared/api/client.ts` con `credentials: 'include'` y listener global ante `401` para volver limpiamente a `<LoginScreen />` al expirar las 24 horas.
  - Botón discreto `Cerrar sesión` en la barra superior de `AppShell`, visible únicamente cuando `authEnabled === true`.
- **Documentación y configuración sin secretos**:
  - Actualización de `.env.example` con las variables documentadas y guía paso a paso de despliegue en `README.md` (Cloudflare Pages + Koyeb Free / Render Free + Neon).

## Capabilities

### New Capabilities
- `acceso-compartido-auth`: Control de acceso interno por clave compartida desde variables de entorno, sesión stateless firmada de 24 horas en cookie `HttpOnly`, protección contra fuerza bruta por IP, validación *fail-closed* al iniciar en exposición pública y pantalla de login/cierre de sesión en el frontend.
- `despliegue-nube`: Empaquetado Docker Java 25 optimizado para 512 MB (Koyeb Free / Render Free), proxy inverso same-origin en Cloudflare Pages (`functions/api/[[path]].ts`), cabeceras HTTP de seguridad, CORS estricto con credenciales y documentación de despliegue sin secretos en el repositorio.

### Modified Capabilities
- *(Ninguna — los módulos existentes de negocio y el esquema de base de datos no cambian sus requisitos funcionales).*

## Impact

- **Backend (`elsistema/backend`)**: `build.gradle` (agrega únicamente `org.springframework.security:spring-security-crypto`), `application.yml`, `application-local.yml`, `CorsConfig.java`, nuevos componentes de auth (`AuthProperties`, `AuthTokenService`, `LoginRateLimiter`, `AuthService`, `AuthSessionFilter`, `AuthController`, DTOs de auth) y `Dockerfile` / `.dockerignore`.
- **Frontend (`elsistema/frontend`)**: nuevo módulo `src/features/auth/`, cambios puntuales en `src/shared/api/client.ts`, `src/App.tsx`, `src/shared/layout/AppShell.tsx` / `AppShell.css`, `functions/api/[[path]].ts` y `public/_headers`.
- **Base de datos**: sin cambios de esquema ni nuevas migraciones Flyway.
- **Documentación / entorno**: `.env.example` y `README.md` (sin commitear jamás `.env`, `.env.local` ni credenciales reales).
- **Supuesto previo que se actualiza**: la exclusión original de "sin autenticación" se mantiene **solo** para el uso local loopback (`127.0.0.1`), pero **no** aplica al despliegue expuesto en internet; no se introducen cuentas multiusuario, roles (RBAC), OAuth/Google Login, recuperación de contraseña ni dominios pagos.
