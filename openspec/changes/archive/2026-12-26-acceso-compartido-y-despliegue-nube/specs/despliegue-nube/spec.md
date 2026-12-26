# Spec Delta — despliegue-nube

## Purpose

Define el empaquetado portable para ejecutar el backend Java 25 en planes gratuitos de 512 MB (Koyeb Free y Render Free), el proxy inverso same-origin en Cloudflare Pages para cookies compatibles en todos los navegadores, las cabeceras de seguridad HTTP y la documentación de despliegue sin secretos en el repositorio.

## ADDED Requirements

### Requirement: Empaquetado Docker Java 25 para planes gratuitos de 512 MB
El backend SHALL incluir un `Dockerfile` multi-stage con Java 25 y usuario no-root que respete el puerto dinámico del hosting (`PORT` o `SERVER_PORT`), escuche en `0.0.0.0`, active la autenticación obligatoria y acote la memoria de la JVM para operar de forma estable dentro de 512 MB RAM.

#### Scenario: Contenedor respeta puerto dinámico y configuración segura por defecto
- **WHEN** Koyeb o Render construyen y ejecutan la imagen Docker definiendo `PORT=8000` junto con las variables de base de datos y autenticación
- **THEN** la aplicación arranca como usuario no-root escuchando en `0.0.0.0:8000`, con autenticación habilitada, cookie `Secure` activa y uso de heap acotado dentro del límite del contenedor

#### Scenario: Archivo .dockerignore excluye secretos y artefactos locales
- **WHEN** se construye la imagen Docker desde `elsistema/backend`
- **THEN** `.dockerignore` impide incluir archivos `.env`, `.env.local`, `.neon`, logs y artefactos de compilación previos dentro del contexto de build

### Requirement: Proxy inverso same-origin en Cloudflare Pages
El frontend SHALL incluir una Cloudflare Pages Function que reenvíe todas las solicitudes `/api/*` hacia el origen configurado en `BACKEND_ORIGIN`, preservando método, cuerpo, `Cookie`, `Set-Cookie` e IP de cliente para que la sesión funcione en el mismo origen en todos los navegadores.

#### Scenario: Reenvío de login y preservación de Set-Cookie same-origin
- **WHEN** un navegador envía `POST /api/v1/auth/login` contra el dominio de Cloudflare Pages
- **THEN** la función reenvía la petición a `BACKEND_ORIGIN` con la cabecera de IP de cliente (`CF-Connecting-IP` / `X-Forwarded-For`) y devuelve la respuesta junto con la cabecera `Set-Cookie` en el mismo origen

#### Scenario: Variable BACKEND_ORIGIN faltante o inválida
- **WHEN** se invoca `/api/*` en Cloudflare Pages sin `BACKEND_ORIGIN` configurado
- **THEN** la función responde HTTP `502` con un mensaje JSON de error sin filtrar detalles internos ni credenciales

### Requirement: Cabeceras de seguridad HTTP y CORS estricto con credenciales
Tanto el backend como el hosting estático del frontend SHALL emitir cabeceras básicas de seguridad HTTP, y el backend SHALL habilitar credenciales en CORS rechazando el comodín `*` cuando hay autenticación activa.

#### Scenario: Respuestas de la API incluyen cabeceras defensivas y sin caché
- **WHEN** un cliente recibe cualquier respuesta bajo `/api/v1/**`
- **THEN** el backend incluye `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y `Cache-Control: no-store`

#### Scenario: Configuración CORS con wildcard se rechaza en modo autenticado
- **WHEN** el backend inicia con autenticación habilitada y `CORS_ALLOWED_ORIGIN` contiene `*`
- **THEN** el inicio falla explícitamente impidiendo exponer credenciales entre orígenes arbitrarios

#### Scenario: Respuestas estáticas del frontend incluyen cabeceras de seguridad
- **WHEN** Cloudflare Pages sirve la SPA compilada
- **THEN** la configuración `public/_headers` aplica `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: strict-origin-when-cross-origin`

### Requirement: Plantilla de entorno y guía de despliegue sin secretos en el repositorio
El repositorio SHALL documentar todas las variables de entorno requeridas en `.env.example` y ofrecer una guía paso a paso en `README.md` para desplegar en Cloudflare Pages, Koyeb Free / Render Free y Neon sin subir secretos reales a GitHub.

#### Scenario: Variables nuevas documentadas con valores de ejemplo inocuos
- **WHEN** un usuario revisa `.env.example` en el repositorio público
- **THEN** encuentra placeholders seguros para `APP_AUTH_ENABLED`, `APP_AUTH_PASSWORD_HASH`, `APP_AUTH_PASSWORD`, `AUTH_TOKEN_SECRET`, `APP_AUTH_COOKIE_SECURE`, `APP_AUTH_TRUST_PROXY_HEADERS` y `BACKEND_ORIGIN`, sin ninguna credencial real
