# Spec Delta — acceso-compartido-auth

## Purpose

Protege los datos operativos de SpiroSystem cuando se expone en internet mediante una clave única compartida leída de variables de entorno, sesiones stateless de 24 horas en cookie `HttpOnly` firmada, defensa contra fuerza bruta por IP y una pantalla de acceso en el frontend.

## ADDED Requirements

### Requirement: Autenticación por clave compartida desde variables de entorno
El sistema SHALL validar el ingreso únicamente contra una clave compartida provista por variables de entorno del servidor (hash BCrypt o clave en tiempo constante), sin almacenar credenciales ni hashes en el código fuente, el repositorio ni el frontend.

#### Scenario: Ingreso exitoso con clave válida
- **WHEN** un operador envía `POST /api/v1/auth/login` con la clave correcta configurada en el servidor
- **THEN** el backend responde HTTP `200`, emite la cookie de sesión firmada y devuelve el estado autenticado sin exponer la clave ni el secreto de firma

#### Scenario: Ingreso rechazado con clave incorrecta
- **WHEN** un operador envía `POST /api/v1/auth/login` con una clave vacía o incorrecta
- **THEN** el backend responde HTTP `401` con un mensaje claro en español y sin emitir cookie de sesión

### Requirement: Sesión stateless de 24 horas resistente a reinicios
La sesión autenticada SHALL almacenarse en una cookie `HttpOnly` con `SameSite=Lax`, vigencia de 24 horas (`Max-Age=86400`), atributo `Secure` en producción y token firmado con clave secreta del servidor, sin depender de memoria volátil.

#### Scenario: La sesión sobrevive a la suspensión o reinicio del servidor
- **WHEN** el servidor se suspende por inactividad y vuelve a iniciar con el mismo secreto de firma mientras no hayan transcurrido 24 horas
- **THEN** las peticiones posteriores con la cookie `spiro_session` válida siguen siendo aceptadas con HTTP `200` sin volver a pedir la clave

#### Scenario: Sesión expirada o alterada es rechazada
- **WHEN** un cliente envía una cookie `spiro_session` vencida o con firma inválida
- **THEN** el backend rechaza la petición con HTTP `401` e indica que debe iniciar sesión nuevamente

### Requirement: Protección de rutas de la API de negocio
Cuando la autenticación está habilitada, el backend SHALL exigir una sesión válida en toda ruta bajo `/api/v1/**`, exceptuando únicamente `GET /api/v1/health`, `GET /api/v1/auth/status`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout` y solicitudes `OPTIONS`.

#### Scenario: Ruta operativa sin cookie de sesión
- **WHEN** un cliente solicita `GET /api/v1/pedidos` o cualquier otro recurso operativo sin sesión válida
- **THEN** el backend responde HTTP `401` con código `UNAUTHORIZED` y sin incluir datos operativos

#### Scenario: Verificación de estado del servicio y cierre de sesión públicos
- **WHEN** un cliente solicita `GET /api/v1/health` o `GET /api/v1/auth/status` sin sesión
- **THEN** el backend responde HTTP `200` con el estado de salud o de autenticación sin filtrar datos de clientes, pedidos ni pagos

### Requirement: Defensa contra fuerza bruta por IP
El backend SHALL bloquear temporalmente intentos de login desde una IP que acumule 5 fallos consecutivos dentro de una ventana de 15 minutos, acotando el tamaño de la estructura en memoria para preservar estabilidad en servidores de 512 MB.

#### Scenario: Bloqueo temporal tras 5 intentos fallidos
- **WHEN** una misma IP falla `POST /api/v1/auth/login` 5 veces en 15 minutos y realiza un sexto intento
- **THEN** el backend responde HTTP `429` con código `TOO_MANY_ATTEMPTS`, cabecera `Retry-After` en segundos y mensaje indicando cuándo reintentar

#### Scenario: Login válido reinicia el contador de fallos
- **WHEN** una IP con 3 intentos fallidos previos envía la clave correcta antes de alcanzar el límite
- **THEN** el backend responde HTTP `200`, emite la cookie de sesión y limpia el contador de fallos de esa IP

#### Scenario: Límite de entradas en memoria ante tráfico distribuido
- **WHEN** se registran intentos desde más de 10.000 IPs distintas simultáneamente
- **THEN** el limitador depura registros vencidos o excedentes sin superar el tope configurado ni provocar agotamiento de memoria

### Requirement: Validación fail-closed en exposición pública y modo local directo
El servidor SHALL negarse a arrancar si la autenticación está habilitada o si escucha fuera de loopback (`0.0.0.0`) sin clave configurada y sin un secreto de firma de al menos 32 caracteres. En loopback local (`127.0.0.1`), la autenticación SHALL iniciar deshabilitada por defecto.

#### Scenario: Arranque público sin secretos es rechazado
- **WHEN** el backend inicia con `server.address=0.0.0.0` o `app.auth.enabled=true` sin clave de acceso o con secreto de firma menor a 32 caracteres
- **THEN** el proceso falla al iniciar con un error explícito en los logs indicando la variable faltante o inválida

#### Scenario: Arranque local loopback mantiene ingreso directo
- **WHEN** el backend inicia en `127.0.0.1` con la configuración por defecto sin habilitar autenticación
- **THEN** `GET /api/v1/auth/status` devuelve `authEnabled: false` y `authenticated: true`, permitiendo operar localmente sin pantalla de login

### Requirement: Pantalla de acceso, cierre de sesión y despertar en frío en frontend
Cuando la autenticación está habilitada y no hay sesión válida, el frontend SHALL mostrar la pantalla de ingreso con la identidad visual de Spiro (sin emojis), manejar errores y bloqueos `429`, permitir cerrar sesión y mostrar aviso de despertar en frío si el servidor tarda más de 3 segundos (timeout de 65 segundos).

#### Scenario: Expiración de sesión devuelve al login
- **WHEN** el operador ya está dentro de la aplicación y cualquier llamada a la API responde HTTP `401`
- **THEN** el frontend limpia el estado autenticado y vuelve a mostrar la pantalla de ingreso con un aviso claro

#### Scenario: Aviso de despertar del servidor en frío
- **WHEN** una petición de verificación de sesión o ingreso tarda más de 3 segundos en responder
- **THEN** la interfaz muestra un aviso indicando que el servidor en la nube se está despertando y mantiene la espera hasta 65 segundos

#### Scenario: Cierre de sesión explícito
- **WHEN** el operador presiona `Cerrar sesión` en la barra superior con autenticación habilitada
- **THEN** el frontend envía `POST /api/v1/auth/logout`, el backend invalida la cookie con `Max-Age=0` y la UI regresa a la pantalla de ingreso
