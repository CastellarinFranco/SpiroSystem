# SpiroSystem

Sistema interno de gestión operativa para **Spiro** (emprendimiento de impresión 3D), diseñado para centralizar clientes, pedidos multi-producto, cobros/señas, biblioteca de modelos 3D con bitácora técnica, trabajos de impresión y reportes en una única aplicación web.

---

## ¿Qué problema resuelve?

Hasta ahora, la operación diaria de Spiro estaba fragmentada entre:
- Una planilla de **Google Sheets** (pedidos, señas, medios de pago y notas manuales).
- Un tablero de **Miro** usado como catálogo visual de modelos.
- **Carpetas locales** con archivos `.stl` y `.gcode`.

Esa dispersión generaba riesgo de inconsistencias en señas/saldos y pérdida de trazabilidad sobre qué parámetros de impresión funcionaron o fallaron al volver a fabricar un modelo. **SpiroSystem** unifica toda la operatoria en una base relacional en la nube (PostgreSQL en Neon) con respaldo documental y reglas claras.

---

## Alcance funcional y requisitos (v1.0)

### Módulos principales
1. **Gestión de clientes liviana**:
   - Alta, edición, búsqueda y baja lógica con `ID` autogenerado.
   - Identidad mínima flexible: requiere al menos `nombre_completo` o `apodo` (sin DNI ni correo electrónico).
   - `whatsapp` (texto plano) e `instagram` opcionales e independientes, únicos entre clientes activos.
2. **Biblioteca de modelos 3D + bitácora técnica**:
   - Solo `nombre` es obligatorio; `categoria`, `url_origen` (enlace clicable a MakerWorld/Cults3D), `url_publicidad_drive` (enlace clicable a Google Drive), `ruta_archivo_local` y `notas_tecnicas` son opcionales.
   - Bitácora histórica alimentada desde los trabajos de impresión vinculados al modelo (`BIEN`, `CON_DETALLES`), con parámetros opcionales de filamento, gramos, horas y observaciones.
3. **Pedidos multi-producto y pagos/señas**:
   - Pedidos con uno o más productos de avance independiente (`SOLICITADO`, `PENDIENTE_IMPRESION`, `IMPRIMIENDO`, `REALIZADO`, `CANCELADO`), con soporte inicial en consulta sin precio cerrado (`monto_total` y `precio_unitario` opcionales mientras está en `SOLICITADO`).
   - Cálculo automático editable de fecha estimada (`fecha_base + 14 días`).
   - Registro de señas, pagos parciales, saldo o pago total (`EFECTIVO`, `TRANSFERENCIA` y `MIXTO` derivado automáticamente en el pedido) con recálculo transaccional de `monto_pagado` y `fecha_saldado`.
4. **Reglas comerciales flexibles con excepción manual auditable**:
   - **Seña mínima ≥ 50%**, **ventana de entrega 7–30 días** y **entrega con saldo completo** funcionan como guías por defecto: el sistema advierte y exige confirmación explícita (`excepcion_sena`, `excepcion_plazo`, `excepcion_entrega`) para casos de familiares, conocidos o urgencias.
5. **Trabajos de impresión ligados a pedidos**:
   - Estados permitidos: `PENDIENTE`, `IMPRIMIENDO` e `IMPRESO` (sin estado `FALLIDO` ni trabajos huérfanos fuera de pedido; si se necesita reimprimir, el trabajo vuelve a `PENDIENTE`).
6. **Reportes y migración histórica**:
   - Reportes de clientes frecuentes, clientes que más pagaron (con drill-down al detalle del cliente), modelos más vendidos, pendientes de impresión y saldos pendientes.
   - Carga histórica única ejecutada directamente en Neon (`clientes`, `modelos`, `pedidos`, `pedido_productos`, `pagos_pedido` y `trabajos_impresion`) a partir de la planilla operativa y la carpeta de modelos 3D, sin pantalla adicional de migración.
7. **Baja lógica universal e integridad referencial**:
   - Ninguna entidad se elimina físicamente de la base (`activo = FALSE`, `deleted_at`) y todas las llaves foráneas mantienen `ON DELETE RESTRICT`.

### Exclusiones definitivas del proyecto
- **Sin gestión de impresoras**: Spiro opera sobre una única impresora; no se modelan ni trackean máquinas.
- **Sin autenticación / roles multiusuario**: es un sistema 100% interno para un único operador.
- **Sin almacenamiento binario**: no se suben `.stl`, `.gcode` ni imágenes al servidor o base de datos (solo URLs o rutas locales de texto).
- **Sin integración con WhatsApp API ni pasarela de pagos**: los cobros son externos y el WhatsApp se almacena como texto plano.

---

## Arquitectura y Stack Tecnológico

```text
Browser (http://localhost:5173)
  └─ SPA React 18 + TypeScript 5.9 + Vite 7.3
       │  HTTP / JSON (/api/v1/*)
       ▼
Backend (http://localhost:8080)
  └─ Spring Boot 4.2.0 (Java 25, Gradle 9.9.4, Lombok 1.18.48)
       ├─ Controllers + DTOs (@Valid) + @RestControllerAdvice
       ├─ Services (reglas de negocio y excepciones)
       ├─ Repositories (Spring Data JPA / Hibernate, ddl-auto=validate)
       └─ Flyway (common/V1..V3 + postgresql/V2, V4, V5)
            │  JDBC + SSL
            ▼
Neon PostgreSQL (Free Tier — 6 tablas en esquema public)
```

### Modelo de datos (6 tablas en PostgreSQL)
- `clientes`
- `modelos`
- `pedidos`
- `pedido_productos`
- `pagos_pedido`
- `trabajos_impresion`

*(Además de `flyway_schema_history`, administrada automáticamente por Flyway.)*

---

## Estructura del repositorio

```text
SpiroSystem/
├── elsistema/
│   ├── backend/               # API REST Java 25 + Spring Boot 4.2.0 + Gradle 9.9.4 + Flyway
│   └── frontend/              # SPA React 18 + TypeScript + Vite + Vitest
├── knowledge-base/            # Base de conocimiento del dominio (visión, ERD, reglas RN-*, flujos)
├── design-system/             # Tokens CSS (#4C182E / #F0BB31), marca y vistas de referencia
├── openspec/                  # Especificaciones vivas (specs/) y changes OpenSpec
├── scripts/                   # Scripts de inicio/cierre rápido en Windows
├── CHANGES.md                 # Roadmap de 10 changes (C-01 a C-10) y dependencias
├── AGENTS.md                  # Convenciones y reglas duras del proyecto
└── .env.example               # Plantilla de variables de entorno
```

---

## Cómo arrancar el proyecto

### 1. Requisitos previos
- **Java JDK 25** (el proyecto usa Gradle Toolchain para Java 25; se probó con Eclipse Temurin `25.0.2`).
- **Node.js** y **npm** (probado con Node `24.x` / npm `11.x`).
- **Neon PostgreSQL** (opcional si querés ejecutar en modo local en memoria con H2).

### 2. Configurar variables de entorno (para usar Neon)
- Si vinculaste el proyecto con `neon init`, tus variables ya están en `.env.local` en la raíz del repositorio (ignorado por Git).
- Alternativamente, podés copiar [.env.example](.env.example) como `.env` en la raíz y completar `DB_URL`, `DB_USERNAME` y `DB_PASSWORD`.

> **Carga automática**: la tarea `bootRun` de `elsistema/backend/build.gradle` lee automáticamente `.env` / `.env.local` y convierte `DATABASE_URL_UNPOOLED` / `DATABASE_URL` al formato JDBC de PostgreSQL. Al ejecutar el JAR compilado directamente (`java -jar`), exportá `DB_URL`, `DB_USERNAME` y `DB_PASSWORD` de forma explícita en el entorno. Al iniciar, **Flyway** crea/valida las tablas en Neon sin pasos manuales adicionales.

### 2.5. Arranque rápido en Windows (1 clic)
Desde Windows podés usar directamente:
- **`scripts\Iniciar SpiroSystem.bat`**: levanta backend y frontend ocultos (instala `node_modules` si es la primera vez), muestra una ventana de progreso y abre `http://localhost:5173` al terminar. Los logs quedan en `scripts\logs\`.
- **`scripts\Cerrar SpiroSystem.bat`**: detiene backend y frontend (`8080` y `5173`).
- Para tener los accesos directos con ícono de Spiro en tu Escritorio, ejecutá una vez `powershell -ExecutionPolicy Bypass -File .\scripts\crear-accesos-escritorio.ps1`.

### 3. Levantar el Backend

**Opción A — Conectado a Neon PostgreSQL (usa `.env.local` o `.env`):**
```powershell
cd elsistema/backend
.\gradlew.bat bootRun
```

**Opción B — Modo local offline con H2 en memoria (sin Neon):**
```powershell
cd elsistema/backend
.\gradlew.bat bootRun --args='--spring.profiles.active=local'
```

Podés verificar que el backend levantó consultando:
`GET http://localhost:8080/api/v1/health` → `{"status":"UP","service":"spiro-system"}`

### 4. Levantar el Frontend

En otra terminal:
```powershell
cd elsistema/frontend
npm install
npm run dev
```

Abrí **http://localhost:5173** en el navegador. El proxy de Vite redirige `/api` hacia `http://localhost:8080`.

### 5. Ejecutar tests y build

**Backend:**
```powershell
cd elsistema/backend
.\gradlew.bat test --no-daemon
```

**Frontend:**
```powershell
cd elsistema/frontend
npm test -- --run
npm run build
```

---

### 6. Despliegue gratuito en la nube (Cloudflare Pages + Koyeb/Render + Neon)

Esta configuración permite que otra persona use SpiroSystem desde su navegador sin clonar el repositorio ni instalar Java/Node, manteniendo el repositorio público y **sin exponer contraseñas ni credenciales**.

1. **Generar secretos privados (en tu PC, nunca en GitHub):**
   - Elegí una clave de acceso larga (16+ caracteres) y, opcionalmente, generá su hash BCrypt.
   - Generá `AUTH_TOKEN_SECRET` (32+ caracteres aleatorios, por ejemplo en PowerShell):
     ```powershell
     [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
     ```
2. **Backend en Koyeb Free (o Render Free):**
   - Creá un nuevo servicio conectado al repo de GitHub usando **Docker** con root/contexto `elsistema/backend` (`elsistema/backend/Dockerfile`).
   - Cargá como variables de entorno privadas:
     - `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` (de tu proyecto en Neon)
     - `APP_AUTH_ENABLED=true`
     - `APP_AUTH_PASSWORD` (o `APP_AUTH_PASSWORD_HASH`)
     - `AUTH_TOKEN_SECRET` (el secreto de 32+ caracteres)
     - `APP_AUTH_COOKIE_SECURE=true`
     - `APP_AUTH_TRUST_PROXY_HEADERS=true`
     - `CORS_ALLOWED_ORIGIN=https://<tu-proyecto>.pages.dev`
3. **Frontend en Cloudflare Pages:**
   - Conectá el repo de GitHub con:
     - **Root directory:** `elsistema/frontend`
     - **Build command:** `npm run build`
     - **Build output directory:** `dist`
   - En **Settings → Environment variables** agregá `BACKEND_ORIGIN=https://<tu-servicio>.koyeb.app` (sin barra final). La función `elsistema/frontend/functions/api/[[path]].ts` reenvía `/api/*` como *same-origin* para que la cookie `HttpOnly` de 24 horas funcione en todos los navegadores.
4. **Uso remoto:**
   - Si Koyeb/Render estuvo inactivo (1 h en Koyeb, 15 min en Render), la primera carga muestra *"Despertando el servidor en la nube..."* y puede tardar unos segundos. La sesión dura **24 horas** aunque el servidor se suspenda.
   - Las rutas locales (`ruta_archivo_local` tipo `C:\...`) solo existen en la PC donde se guardaron; para compartir archivos entre computadoras usá los enlaces de Google Drive o MakerWorld.

---

## Documentación y Roadmap

- Índice técnico completo: [knowledge-base/README.md](knowledge-base/README.md)
- Roadmap de implementación (`C-01` a `C-10`): [CHANGES.md](CHANGES.md)
  - `[x]` `C-01 project-bootstrap-and-schema` (Infraestructura base, Flyway, Neon y AppShell)
  - `[x]` `C-02 clientes-backend-api` (API REST `/api/v1/clientes` y reglas `RN-CL-01..04`)
  - `[x]` `C-03 modelos-backend-api` (API REST `/api/v1/modelos` y reglas `RN-MO-01`, `RN-MO-03`)
  - `[x]` `C-04 pedidos-y-productos-backend` (API REST `/api/v1/pedidos` y reglas `RN-PE-01..05`, `RN-PE-07..08`)
  - `[x]` `C-05 pagos-pedido-backend` (API REST `/api/v1/pedidos/{pedidoId}/pagos` y recálculo `RN-PE-06`)
  - `[x]` `C-06 trabajos-impresion-y-bitacora-backend` (API REST `/api/v1/trabajos-impresion` y `/api/v1/modelos/{id}/bitacora`)
  - `[x]` `C-07 clientes-y-modelos-frontend` (Pantallas React de Clientes, Modelos 3D y bitácora técnica)
  - `[x]` `C-08 pedidos-pagos-y-trabajos-frontend` (Pantallas React de Pedidos, Pagos/Excepciones y Cola de Trabajos)
  - `[x]` `C-09 reportes-operativos-y-comerciales` (API REST `/api/v1/reportes` y tablero React operativo/comercial)
  - `[x]` `C-10 migracion-historica-sheets-csv` (Migración histórica única directa en Neon: 44 clientes, 61 modelos, 69 pedidos, 83 ítems, 86 pagos y 67 trabajos, sin UI/endpoint extra)
