# Descripción General

## Stack tecnológico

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

## Arquitectura general

```
+-----------------------------------+
|  Browser (localhost:5173)         |
|  React + TypeScript + Vite        |
+-----------------+-----------------+
                  | HTTP / JSON (REST /api/v1/*)
                  v
+-----------------------------------+
|  Backend (localhost:8080)         |
|  Spring Boot 4.2.0 (Java 25)      |
|  - Controllers + DTOs + @Valid    |
|  - Services (Reglas y Excepciones)|
|  - Repositories (Spring Data JPA) |
|  - Flyway (ddl-auto = validate)   |
+-----------------+-----------------+
                  | JDBC + SSL (Pooling)
                  v
+-----------------------------------+
|  PostgreSQL Cloud                 |
|  Neon (Free Tier, 0.5 GB)         |
+-----------------------------------+
```

La arquitectura separa explícitamente una **API REST en capas** (siguiendo las convenciones de `sistemamodelo/` TP6) y una **SPA en React + TypeScript**, priorizando la **mantenibilidad** a largo plazo y un costo operativo de **\$0**. Flyway controla la evolución del esquema en Neon con `hibernate.ddl-auto=validate`, evitando desfasajes silenciosos entre entidades Java y tablas reales.

## Integraciones externas

| Servicio | Propósito | Tipo |
|---|---|---|
| Neon (PostgreSQL Cloud) | Persistencia relacional administrada en capa gratuita con *auto-wake* y backups exportables | JDBC / SSL |
| MakerWorld / Cults3D | Referencia clicable al diseño 3D original (solo URL guardada en BD) | Enlace externo sin API |
| Google Drive | Acceso clicable a carpetas/imágenes de publicidad o archivos en la nube | Enlace externo sin API |
| Google Sheets (exportación CSV) | Fuente única para la migración inicial de ~70 pedidos históricos | Archivo CSV local |

## API REST

Todos los endpoints viven bajo el prefijo `/api/v1` y devuelven JSON uniforme (incluyendo errores estructurados vía `@RestControllerAdvice`):

- **Clientes (`/api/v1/clientes`)**: listado/búsqueda, alta, edición, detalle con historial de pedidos y baja lógica (`DELETE` lógico).
- **Modelos (`/api/v1/modelos`)**: listado/búsqueda por nombre o categoría, alta, edición, detalle con bitácora consolidada de impresiones y baja lógica.
- **Pedidos (`/api/v1/pedidos`)**: listado con filtros rápidos (en consulta, por imprimir, realizados, con saldo pendiente, atrasados), alta multi-producto, actualización de precios/estado/fecha estimada (con flags de excepción), registro de entrega y cancelación/baja lógica.
- **Pagos de pedido (`/api/v1/pedidos/{pedidoId}/pagos`)**: alta de seña/pago parcial/saldo con `medio_pago`, listado y anulación lógica (recalculando `monto_pagado` y fechas).
- **Trabajos de impresión (`/api/v1/trabajos-impresion`)**: cola de productos pendientes, creación/actualización de estado (`PENDIENTE`, `IMPRIMIENDO`, `IMPRESO`; sin estado `FALLIDO`) con datos técnicos opcionales para la bitácora del modelo.
- **Reportes (`/api/v1/reportes`)**: `/clientes-frecuentes`, `/modelos-mas-vendidos`, `/pendientes-impresion`, `/saldos-pendientes`.
- **Migración histórica (`C-10`)**: ejecutada una única vez directamente sobre PostgreSQL en Neon; no existe endpoint ni pantalla permanente de importación CSV en `elsistema/`.
