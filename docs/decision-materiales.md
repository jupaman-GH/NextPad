# Decisión: materiales de ventana y transparencia de WebView2

## Contexto

La Fase 4 del plan pide una ventana sin marco con materiales Mica, Mica Alt,
Acrílico, Difuso y Sólido. El riesgo principal es si WebView2 deja ver el
material del sistema con la ventana transparente.

## Qué se implementó

- `src-tauri/tauri.conf.json`: ventana sin marco (`decorations: false`),
  transparente (`transparent: true`) y con sombra del sistema.
- `src-tauri/src/window_material.rs`: comando `apply_window_material` que usa
  DWM (`DwmSetWindowAttribute`):
  - `DWMWA_SYSTEMBACKDROP_TYPE`: Sólido → `DWMSBT_NONE`, Mica →
    `DWMSBT_MAINWINDOW`, Mica Alt → `DWMSBT_TABBEDWINDOW`, Acrílico →
    `DWMSBT_TRANSIENTWINDOW`.
  - `DWMWA_USE_IMMERSIVE_DARK_MODE` según la base del tema.
  - `DWMWA_WINDOW_CORNER_PREFERENCE`: esquinas redondeadas, rectas cuando la
    ventana está maximizada.
- La interfaz deja `html`, `body` y la raíz transparentes; en Mica, Mica Alt y
  Acrílico la capa `.app` también es transparente y las barras usan el tinte
  con la opacidad del tema (`--material-surface-rgba`). El editor siempre
  pinta su propio fondo opaco.
- Difuso se dibuja en la interfaz con gradientes radiales y el tinte del tema
  sobre el fondo de ventana.
- Sólido usa los colores opacos del tema.

## Respaldo

Si DWM no admite el material (por ejemplo Windows 10 o un sistema que no es
Windows), el comando devuelve error y la interfaz marca
`data-material-fallback="true"`: vuelve a pintar el fondo Sólido del tema para
que el texto siga siendo legible. En una compilación de Windows 11, las cuatro
llamadas a `apply_window_material` (mica, acrylic, micaAlt, solid) devolvieron
`ok` en la prueba real.

## Verificación realizada

- Prueba real por CDP con Tauri dev: la ventana muestra la barra de título
  propia, el menú, los diálogos con barra integrada y las animaciones.
- Material Difuso y Mica se aplicaron en vivo desde el editor de temas; el
  tinte `#FF6600` y la opacidad cambiaron `--material-surface-rgba` y el fondo
  de la aplicación.
- La apariencia exacta del material nativo detrás de la ventana depende del
  escritorio y del compositor de Windows; las capturas de la página confirman
  la interfaz, no el efecto del escritorio.
