# Actores y Roles

## Actores del sistema

| Actor | Descripción | Cómo interactúa |
|---|---|---|
| Operador / Administrador (Franco) | Dueño y operador interno de Spiro. Único usuario del sistema en v1 | Opera la aplicación web React localmente contra la API Spring Boot y la base Neon para gestionar clientes, pedidos, pagos, modelos, trabajos de impresión y reportes |

**Nota de exclusión**: Los clientes finales de Spiro **no** tienen acceso al sistema, no existe portal público ni login, y queda explícitamente excluido cualquier esquema de autenticación o roles multiusuario.

## RBAC — Matriz de permisos

Al existir un único actor interno sin autenticación, no aplica un modelo RBAC multi-rol. Todas las operaciones quedan disponibles para el operador con **restricción estricta contra borrado físico**:

| Rol | Recurso | Permisos (CRUD) |
|---|---|---|
| Operador | Clientes | Crear, Leer, Actualizar, Baja lógica (`activo = false`) |
| Operador | Modelos y bitácora | Crear, Leer, Actualizar, Baja lógica (`activo = false`) |
| Operador | Pedidos y productos | Crear, Leer, Actualizar, Cancelar / Baja lógica (`activo = false`) |
| Operador | Pagos de pedido | Crear, Leer, Baja lógica (`activo = false`) |
| Operador | Trabajos de impresión | Crear, Leer, Actualizar estado/bitácora, Baja lógica (`activo = false`) |
| Operador | Reportes | Leer reportes operativos y comerciales (la migración histórica `C-10` fue una carga única directa en Neon) |

## Rutas públicas

Dado que el sistema corre en entorno interno (`localhost` para backend y frontend) y no implementa login por decisión de producto, **todas las rutas de la SPA y endpoints `/api/v1/**` son accesibles directamente sin token ni sesión** dentro de la máquina local.

- La protección de acceso a la base de datos en **Neon** recae exclusivamente en las credenciales configuradas por variables de entorno locales (`.env`), nunca expuestas en el frontend ni versionadas en Git.
