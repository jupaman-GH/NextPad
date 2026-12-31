# Decisión de motor del editor — Fase 2

## Decisión

Se usa **CodeMirror 6** como motor del editor de NextPad. No se cambia a Monaco.

## Prueba de rendimiento

- Equipo: Windows, Microsoft Edge en modo headless (Chromium, el mismo motor de WebView2 que usa la app).
- Página de prueba: `tests/perf/perf.html` + `tests/perf/perf.ts`. Se abre con Vite y se ejecuta con Edge headless.
- Texto generado: líneas repetidas de 92 caracteres (`const mensaje = "hola mundo"; // …`).
- Se mide la creación del `EditorState`, el montaje de la vista, una edición, 50 pulsaciones seguidas y dos desplazamientos (mitad y final).
- Configuración medida: CodeMirror 6 con `basicSetup`, números de línea, plegado, historial, búsqueda, guías de indentación y fuente de 14 px.

| Tamaño | Caracteres | Líneas | Crear estado | Montar vista | 1 edición | 50 ediciones | Desplazar a mitad | Desplazar al final |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 MB | 10 485 811 | 120 526 | 6,2 ms | 4,3 ms | 2,1 ms | 17,5 ms | 0,2 ms | 0,0 ms |
| 100 MB | 104 857 651 | 1 205 260 | 107,4 ms | 3,5 ms | 1,0 ms | 17,9 ms | 0,0 ms | 0,1 ms |

## Prueba en la app real

- Se abrió una sesión con tres pestañas, una de ellas un archivo de 10 MB, mediante los comandos Rust y Tauri.
- La barra de estado mostró `Longitud: 10485760 · Líneas: 120526`.
- Al escribir un carácter en el archivo de 10 MB, el editor lo insertó, marcó la pestaña como modificada y actualizó la longitud a `10485761` en unos 12 ms de tiempo de pared (incluye la espera de la prueba).
- Abrir, editar y guardar archivos pequeños con CRLF, división en dos paneles sincronizados, búsqueda básica, ir a línea, cambio de EOL, modo sobrescribir, espacios visibles, guías de indentación, guardar todo y cerrar las demás pestañas se probaron en la app real.

## Motivos

- CodeMirror 6 abre y edita 10 MB y 100 MB con tiempos bajos y sin bloquear la interfaz.
- El paquete es modular y permite agregar lenguajes y temas por CSS en las fases 3 y 4 sin cambiar el motor.
- Monaco añade más peso y no aporta una ventaja medida para este caso de uso.

## Límites conocidos

- La app lee archivos de hasta 64 MiB en `nextpad-core`; el archivo de 100 MB se probó solo a nivel del editor (CodeMirror) en la página de rendimiento.
- Los documentos de más de 2 000 000 de caracteres no se copian al respaldo automático de recuperación para no frenar la escritura.
- El modo sobrescribir y las guías de indentación son extensiones propias sobre CodeMirror; la búsqueda básica usa el panel de `@codemirror/search`.
