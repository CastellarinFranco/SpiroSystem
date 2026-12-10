# Guía de Marca — Spiro / SpiroSystem

## Identidad y producto

- **Marca**: `Spiro` (activos oficiales de marca provistos por el dueño).
- **Aplicación interna**: `SpiroSystem` (`discovery/discovery.md`, `knowledge-base/README.md`).
- **Tagline de interfaz**: `Taller de Impresión 3D` *(opcional / ajustable desde `design-system/brand.js`)*.
- **Personalidad visual**: calidez mendocina combinada con el **bordó vino profundo (`#4C182E`)** y el **dorado intenso (`#F0BB31`)** del isotipo oficial del dragón en espiral, aplicados con claridad operativa para uso diario.

## Logo y activos oficiales

- **Wordmark oscuro**: `design-system/assets/logo-wordmark-dark.jpg` (`SPIRO` dorado sobre `#4C182E`)
- **Wordmark dorado**: `design-system/assets/logo-wordmark-gold.jpg` (`SPIRO` bordó sobre `#F0BB31`)
- **Isotipo oscuro**: `design-system/assets/logo-icon-dark.jpg` (dragón en espiral dorado sobre `#4C182E`)
- **Isotipo dorado**: `design-system/assets/logo-icon-gold.jpg` (dragón en espiral bordó sobre `#F0BB31`)
- **Trama de marca**: `design-system/assets/pattern-gold.jpg`
- **Wrapper SVG**: `design-system/assets/logo.svg`
- **Regla de uso**: las vistas HTML y futuros mockups importan los activos desde `design-system/assets/` y enlazan texto de marca mediante `design-system/brand.js` (`[data-brand-name]`, `[data-brand-app-name]`).

## Paleta de color oficial

- **Marca primaria — Bordó Spiro**: `#4C182E` (hover `#3B1223`, activo `#2E0D1B`, tinte suave `#F6ECEF`). Usado en encabezado de marca, acciones primarias y contraste alto con blanco cálido `#FFFDFB`.
- **Acento emblemático — Dorado Spiro**: `#F0BB31` (hover `#E0AA20`, texto accesible `#8F6808`, superficie suave `#FEF6E1`, borde `#EBD284`). Usado en botones de acento (`Registrar pago` con texto bordó `#4C182E`), bordes de cabecera y alertas cálidas.
- **Base diurna neutra**: lienzo `#FAF8F6`, tarjetas `#FFFFFF`, superficies suaves `#F3EFF1`, bordes `#E6DEE1` / `#D1C4C9`.
- **Tinta de texto**: `#22161B` principal, `#5B4B52` secundario y `#7F6E75` terciario (prohibido `#000000` puro).
- **Estados semánticos del taller**:
  - `Solicitado` y `Excepción aplicada`: amarillo oficial de Spiro `#F0BB31` con menor opacidad (`rgba(240, 187, 49, 0.22)` / `#7D5B04`)
  - `Pendiente de impresión` e `Imprimiendo`: violeta (`rgba(124, 58, 173, 0.12)` / `#642B91`)
  - `Realizado` y `Entregado`: verde taller (`#EAF4ED` / `#1D613B`)
  - `Cancelado` (y acción `Eliminar`): rojo claro (`#FDECEC` / `#B4232C`)

## Tipografía, botones e iconografía

- **Tipografía UI y precios**: pila local del sistema (`--font-sans`: `'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif`) para todo el texto y valores monetarios (`font-variant-numeric: tabular-nums` para alinear columnas sin aspecto robótico de consola).
- **Tipografía monoespaciada**: `--font-mono` reservada exclusivamente para rutas de archivos en PC (`D:\Spiro\...`) y códigos hexadecimales técnicos.
- **Botones táctiles**: esquinas de `10px`, relieve sutil con borde inferior y sombra de profundidad (`--shadow-btn-*`), micro-elevación en `:hover` y presión física en `:active`.
- **Iconografía**: exclusivamente iconos SVG limpios de línea fina (`stroke-width: 1.75`). **Prohibido el uso de emojis**.

## Motion y densidad

- **Densidad**: operativa media, con columnas separadas para `Seña` y `Total` en listados de pedidos.
- **Transiciones**: rápidas (`140ms`–`200ms`) con curva `--ease-out`, animando solo propiedades explícitas (`transform`, `background-color`, `border-color`, `box-shadow`) y respetando `@media (prefers-reduced-motion: reduce)`.
