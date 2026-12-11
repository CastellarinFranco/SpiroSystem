# SpiroSystem — Base de Conocimiento

Base de conocimiento canónica de **SpiroSystem**, sistema web interno para gestionar la operación completa del emprendimiento de impresión 3D **Spiro**.

## Índice de Archivos

| Archivo | Contenido |
|---|---|
| [01_vision_y_objetivos.md](01_vision_y_objetivos.md) | Propósito, objetivos del operador, alcance v1.0 y exclusiones explícitas |
| [02_descripcion_general.md](02_descripcion_general.md) | Stack Java/Spring Boot + Flyway + Neon + React/TS/Vite y resumen API REST |
| [03_actores_y_roles.md](03_actores_y_roles.md) | Actor único interno, permisos con baja lógica y ausencia de login |
| [04_modelo_de_datos.md](04_modelo_de_datos.md) | Dominios, ERD, 6 entidades PostgreSQL, constraints e índices parciales |
| [05_reglas_de_negocio.md](05_reglas_de_negocio.md) | Reglas codificadas `RN-*` incluyendo excepciones y manejo de fallos |
| [06_funcionalidades.md](06_funcionalidades.md) | 7 épicas y 13 historias de usuario (`US-001` a `US-013`) con criterios |
| [07_flujos_principales.md](07_flujos_principales.md) | Flujos extremo a extremo de pedidos, impresión/bitácora, cobros y CSV |
| [08_arquitectura_propuesta.md](08_arquitectura_propuesta.md) | Patrones TP6, estructura de carpetas, seguridad y variables de entorno |
| [09_decisiones_y_supuestos.md](09_decisiones_y_supuestos.md) | Decisiones técnicas `DD-01..09` y supuestos `SU-01..04` |
| [10_preguntas_abiertas.md](10_preguntas_abiertas.md) | Inconsistencias resueltas vs. PDF y preguntas abiertas priorizadas |

## Quick Start para Desarrolladores

1. Entender el dominio → [01_vision_y_objetivos.md](01_vision_y_objetivos.md), [03_actores_y_roles.md](03_actores_y_roles.md)
2. Entender los datos → [04_modelo_de_datos.md](04_modelo_de_datos.md)
3. Entender las reglas → [05_reglas_de_negocio.md](05_reglas_de_negocio.md)
4. Entender la arquitectura → [02_descripcion_general.md](02_descripcion_general.md), [08_arquitectura_propuesta.md](08_arquitectura_propuesta.md)
5. Implementar → [07_flujos_principales.md](07_flujos_principales.md), [06_funcionalidades.md](06_funcionalidades.md)
6. Antes de codificar → [10_preguntas_abiertas.md](10_preguntas_abiertas.md)

## Resumen Ejecutivo

SpiroSystem centraliza clientes, pedidos multi-producto, pagos/señas, biblioteca de modelos con bitácora técnica, trabajos de impresión y reportes en una SPA React + TypeScript conectada a una API REST Spring Boot 4.2.0 (Java 25, Gradle 9.9.4, Lombok 1.18.48, JPA/Hibernate, Flyway) respaldada por PostgreSQL en Neon (free tier). Todo el sistema aplica baja lógica universal, reglas comerciales con excepción manual explícita y excluye de forma definitiva la gestión de impresoras y la autenticación multiusuario.
