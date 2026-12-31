# NextPad — Plan de migración a Tauri 2 + React + Rust

Repositorio destino: https://github.com/jupaman-GH/NextPad (vacío al crear este plan).
Base funcional y visual: fork local de NotepadNext (C++/Qt 6) y `PLAN_NextPad.md`.
Estado: plan aprobado para ejecutar por fases pequeñas, con compilación y pruebas al final de cada fase.

---

## 1. Objetivo y alcance

- Crear NextPad desde cero como aplicación de escritorio propia con Tauri 2, React y Rust.
- Tomar de NotepadNext el comportamiento y los datos de lenguajes; no copiar la interfaz Qt ni el código C++.
- Conservar los lineamientos visuales ya definidos: ventana sin marco, barra integrada, temas claro/oscuro/alto contraste, materiales Mica/Acrílico/Difuso/Sólido con color y opacidad configurables, esquinas redondeadas, animaciones discretas, diálogos con barra integrada e instancia única.
- Implementar por fases las funciones de NotepadNext y las funcionalidades extra de `PLAN_NextPad.md` (sección 6).
- Plataforma principal: Windows 10/11. Linux y macOS quedan para después, con material Sólido o Difuso.
- Licencia: **GPL-3.0**, porque los datos de lenguajes y el comportamiento derivan de NotepadNext (GPL-3.0). Incluir `NOTICE` con atribución a NotepadNext, Scintilla/Lexilla y las librerías usadas.

---

## 2. Decisiones técnicas base

| Área | Decisión | Motivo |
|---|---|---|
| Aplicación de escritorio | Tauri 2 | Igual que RustCalcNext y UnRUSTaller; backend Rust, UI web liviana |
| Backend | Rust, workspace con `src-tauri` y `crates/nextpad-core` | Separar lógica probada con `cargo test` de la capa Tauri |
| UI | React 19 + TypeScript + Vite | Stack conocido y ya usado en RustCalcNext |
| Estado UI | Zustand | Simple, ya usado en RustCalcNext |
| Componentes base | Radix UI para diálogos, menús, tooltips, switches y sliders | Accesibles y sin estilo impuesto |
| Animación | Motion | Transiciones de pestañas, paneles y diálogos; respetar movimiento reducido |
| Estilos | CSS Modules + variables CSS generadas desde el tema | Cambio de tema en vivo sin recompilar |
| Editor | **CodeMirror 6** como opción principal | Liviano, modular, buen rendimiento, tags semánticos y themes por CSS |
| Lenguajes del editor | Paquetes oficiales de CodeMirror (`@codemirror/lang-*`), `@codemirror/legacy-modes` y tokenizador genérico para lenguajes sin paquete | Reutiliza los datos de los 88 lenguajes de NotepadNext |
| Editor alternativo | Monaco solo si la prueba de CodeMirror falla en rendimiento o cobertura | Evita cambiar de motor a mitad del proyecto |
| Ajustes | JSON en `%APPDATA%/NextPad/` y modo portátil junto al ejecutable | Sin registro de Windows, fácil de exportar |
| Instancia única | `tauri-plugin-single-instance` | Reenviar archivos y argumentos a la ventana activa |
| Archivos | Comandos Rust propios (leer, guardar, codificar, listar) | Control de codificación, BOM, EOL y escritura atómica |
| Pruebas | `cargo test`, Vitest, Playwright y lista de prueba manual por fase | Cada fase termina con build y prueba |
| Empaquetado | MSI y NSIS con Tauri; ZIP portátil | Distribución simple en Windows |

---

## 3. Inventario de NotepadNext que se migra

### 3.1 Núcleo de archivos y edición

| Función actual | Prioridad | Implementación en NextPad |
|---|---|---|
| Abrir, guardar, guardar como, guardar todo, cerrar, recargar | P0 | Comandos Rust + pestañas con estado modificado |
| Arrastrar y soltar archivos; abrir desde argumentos | P0 | Tauri file drop + instancia única |
| Detección de codificación, BOM y fin de línea | P0 | Rust (`chardetng` o equivalente); selector manual de codificación/EOL |
| Archivos recientes | P1 | `recent.json` y menú Archivo |
| Solo lectura y aviso de cambios externos | P1 | Comprobar mtime/tamaño al enfocar y al guardar |
| Pestañas y vistas divididas | P0/P1 | Pestañas propias; dividir editor en 2 paneles reutilizando el mismo documento |
| Deshacer/rehacer, selección múltiple parcial | P0 | CodeMirror history y multi-cursor |
| Números de línea, guías de indentación, espacios visibles, wrap, zoom | P0 | Extensiones de CodeMirror y ajustes |
| Marcadores | P1 | Estado por documento + gutter propio |
| Coincidencia de llaves y autoindentación | P0/P1 | CodeMirror bracket matching y auto-indent por lenguaje |
| Autocompletado por palabras del documento | P1 | Source propio con palabras del buffer |
| Detección de URL y Ctrl+clic | P2 | Decoración y apertura con el navegador |
| Editor de columnas | P2 | Modo de selección rectangular de CodeMirror |
| Buscar/reemplazar con regex, Quick Find | P0 | Panel propio sobre `@codemirror/search` + búsqueda en pestañas/carpeta en Rust |
| Macros (grabar, reproducir, guardar) | P1 | Motor de pasos propio en TS, persistido en JSON |
| Impresión y vista previa | P2 | Impresión del WebView o exportar HTML/PDF más adelante |
| Sesión y espacio de trabajo por carpeta | P1 | `session.json`; árbol de carpeta en panel lateral |
| EditorConfig y detección de indentación | P1 | Parser propio en Rust/TS; aplicar al abrir y al guardar |
| Importar ajustes de Notepad++ | P2 | Importador de `config.xml` y `stylers.xml` |
| Consola Lua y scripts de usuario | P2/P3 | `mlua` en Rust con API acotada; no bloquear el núcleo |

### 3.2 Paneles actuales

| Panel | Prioridad | Destino |
|---|---|---|
| Folder as Workspace | P1 | Panel lateral de árbol de carpeta |
| File List | P2 | Lista de archivos abiertos si aporta valor; primero pestañas |
| Search Results | P1 | Panel de resultados agrupados por archivo |
| Editor Inspector / Language Inspector | P2 | Integrado en el editor de temas, no como dock de depuración |
| Lua Console | P3 | Solo si se mantiene compatibilidad Lua |
| Debug Log | P3 | Solo modo desarrollador |

### 3.3 Preferencias y apariencia

- Editor de temas completo con vista previa en vivo (interfaz, materiales, editor global, por lenguaje, efectos).
- Selector de material: Mica, Mica Alt, Acrílico, Difuso, Sólido; color y opacidad del tinte.
- Tema claro, oscuro y alto contraste; poder duplicar, importar y exportar JSON.
- Atajos personalizables, barra de herramientas configurable, tamaño y familia de fuente del editor.
- Movimiento reducido y opción para desactivar animaciones/efectos 3D.

---

## 4. Análisis exhaustivo de lenguajes y colores

### 4.1 Qué hay hoy en NotepadNext

- **88 definiciones Lua** en `src/languages/` (incluye `text.lua`, que no tiene lexer).
- Cada Lua define: lexer de Lexilla, extensiones, estilos con `id`, `fgColor`, `bgColor`, `fontStyle`, palabras clave, propiedades del lexer, tamaño de tabulador, comentario de línea y patrones de primera línea.
- Los colores de los 88 lenguajes están pensados **solo para fondo claro** y repiten una paleta básica (azul para palabras clave, verde para comentarios, naranja para números, gris para cadenas, etc.).
- El `RoleMap` actual de NextPad solo reconoce una parte de los nombres de estilo. El análisis automático encontró **79 de 88 lenguajes con estilos sin rol asignado**; esos estilos caen a `default` y pierden su color propio. Ejemplos: `ADDED/DELETED/HEADER` en DIFF, `SECTION/KEY/V_ASSIGNMENT` en INI, `COMMENTBLOCK` en Python, `REGEX` y `VERBATIM` en C/C++/Java/JS, `COMMAND` en PowerShell/LaTeX, `VARIABLE` en PHP/NSIS, `KEYWORD2` en SQL (caso especial), estilos de ABAP/ASN.1/Abaqus, etc.
- Los temas actuales de NextPad aplican un color global por rol y **no usan el color por lenguaje** salvo que el usuario lo sobrescriba. Falta conservar la paleta propia de cada lenguaje como valor por defecto y permitir editarla.
- Los lenguajes modernos tienen huecos importantes (ver 4.3).
- EditorConfig y el `.lua` de cada lenguaje no cubren formato; el autoformateo externo está en `PLAN_NextPad.md` y se migra como fase aparte.

### 4.2 Lo que falta definir por lenguaje

Para cada lenguaje hay que generar una ficha con:

1. Identidad: `id`, nombre visible, alias, extensiones, nombres de archivo exactos (`Makefile`, `Dockerfile`, `.gitignore`, `.env`), patrones de primera línea.
2. Reglas de edición: tabulador (espacios o tabs), tamaño, comentario de línea, comentario de bloque, plegado.
3. Tokens y roles: lista completa de tokens que produce su lexer/gramática, con rol semántico para cada uno.
4. Color por defecto claro: tomado de `fgColor`/`fontStyle` original cuando existe y es coherente.
5. Color por defecto oscuro y alto contraste: generado por rol y revisado por contraste.
6. Color editable por el usuario para cada rol de ese lenguaje.
7. Lenguajes incrustados: CSS/JS dentro de HTML, código dentro de Markdown, PHP dentro de HTML, etc.

### 4.3 Huecos detectados por lenguaje o familia

| Lenguaje / familia | Estado en NotepadNext | Qué hacer en NextPad |
|---|---|---|
| TypeScript, JSX, TSX | Comparten el lexer `cpp` con JavaScript; sin tokens propios de tipos TS y sin parseo real de JSX | Gramática propia de TypeScript/JSX y roles para tipos, interfaces, genéricos y decoradores |
| Vue, Svelte, Astro | `vue` aparece como extensión de HTML; no hay soporte de bloques `<script>`/`<style>` | Gramática/ensamblado aparte con lenguajes incrustados; Svelte y Astro como P2 |
| HTML, PHP | Lexer `hypertext`; PHP básico y sin distinguir variables, clases y funciones | Roles completos de PHP; HTML con CSS/JS incrustados |
| CSS, SCSS, LESS | Los tres usan el lexer `css`; faltan roles de selector, propiedad, valor, at-rule y variable | Mapa de tokens CSS/SCSS/LESS más completo |
| Markdown | Sin resaltado dentro de bloques de código; encabezados, listas y código con roles pobres | Tokens por nivel de encabezado, énfasis, cita, lista, enlace, código y lenguaje incrustado |
| Diff | Colores de añadido/eliminado/encabezado no mapeados | Roles `diffAdded`, `diffRemoved`, `diffChanged`, `diffHeader` |
| JSON / YAML / XML | JSON básico; sin JSONC/JSON5/JSONL; YAML y XML sin validación ni árbol | Tokens completos, validación y árbol plegable; extensiones nuevas |
| TOML | No existe | Lenguaje nuevo P0 |
| Dockerfile, Makefile por nombre, `.env`, `.gitignore`, `.editorconfig`, CSV/TSV, logs | No existen o solo detectan por extensión limitada (`mak/mk`) | Lenguajes y detección por nombre de archivo P0/P1 |
| Kotlin, Scala, Dart, Elixir, Clojure, F#, Groovy | No existen | Nuevos P1/P2 |
| GraphQL, Protobuf, HCL/Terraform, Zig, Solidity, HTTP | No existen | Nuevos P1/P2 |
| LaTeX y TeX | Dos definiciones distintas compiten por `.tex` | Resolver conflicto con prioridad y detección por contenido |
| Abaqus, AutoIt, AviSynth, BaanC, Csound, IHEX/S-Record/Tektronix, etc. | Existen con estilos, pero muchos sin rol mapeado | Mapa de roles completo; gramática genérica o modo legacy cuando no haya paquete moderno |

### 4.4 Modelo de datos propuesto

```json
{
  "id": "cpp",
  "name": "C++",
  "extensions": ["cpp", "cxx", "cc", "h", "hh", "hpp", "hxx", "ino"],
  "filenames": [],
  "firstLine": [],
  "tabSize": 4,
  "useTabs": true,
  "comments": { "line": "//", "blockStart": "/*", "blockEnd": "*/" },
  "styles": {
    "INSTRUCTION WORD": { "role": "keyword", "fg": "#0000FF", "bold": true },
    "STRING": { "role": "string", "fg": "#808080" }
  },
  "keywordGroups": { "0": "alignof and ...", "1": "alignas asm ..." }
}
```

Roles semánticos mínimos:

- Base: `text`, `keyword`, `type`, `builtin`, `function`, `variable`, `parameter`, `property`, `constant`, `number`, `operator`, `punctuation`.
- Texto: `string`, `stringEscape`, `character`, `regex`, `verbatim`.
- Comentarios: `comment`, `commentDoc`.
- Estructura: `preprocessor`, `annotation`, `decorator`, `tag`, `attribute`, `value`, `namespace`, `heading`.
- Especiales: `error`, `link`, `diffAdded`, `diffRemoved`, `diffChanged`, `diffHeader`, `markupBold`, `markupItalic`, `markupStrike`, `markupCode`, `markupQuote`, `markupList`, `invalid`.

Resolución de color por token:

```
color = overrideUsuario(lenguaje, rol)
     ?? defaultValueLenguaje(lenguaje, rol, baseDelTema)
     ?? colorDelTema(baseDelTema, rol)
```

- `baseDelTema` es claro, oscuro o alto contraste.
- El tema guarda `ui`, `editor` y `languages[lenguaje][rol]`.
- Los colores por defecto de cada lenguaje se guardan en el JSON del lenguaje, no dentro del tema; así cambiar de tema no pierde la identidad de cada lenguaje.
- El editor de temas muestra la paleta efectiva por lenguaje y permite restablecer al valor por defecto.

### 4.5 Extracción y control de calidad

1. Crear `scripts/extract-languages` que lea los Lua de NotepadNext y genere `languages/*.json` con estilos, colores, palabras clave, extensiones y metadatos.
2. Generar un mapa de roles **completo**: cada estilo de cada lenguaje debe tener rol asignado; prohibir que caiga a `default` por nombre desconocido. El build falla si queda algún estilo sin rol.
3. Revisar manualmente los roles de los 88 lenguajes y corregir falsos positivos (por ejemplo `COMMENTLINE` en Python, `KEYWORD1..7` en BlitzBasic, `DEFAULT` y `DEFAULT STYLE`).
4. Para cada lenguaje nuevo y para los que cambian de gramática (TS, JSX, TOML, Markdown, etc.) definir su tabla de tokens y roles antes de escribir la gramática.
5. Crear fixtures de prueba por lenguaje en `tests/fixtures/languages/<id>/sample.<ext>` y snapshots de tokens/roles esperados.
6. Validar contraste de los colores por defecto (objetivo WCAG AA 4.5:1 para texto sobre fondo) y avisar, no bloquear, si el usuario elige un color de bajo contraste.
7. Exportar/importar temas en JSON. Importar `stylers.xml` de Notepad++ queda como P2.

### 4.6 Estrategia de resaltado en CodeMirror 6

- Usar paquetes oficiales `@codemirror/lang-*` para los lenguajes populares (C/C++, Java, Python, JavaScript/TypeScript, JSON, HTML, CSS, XML, SQL, Rust, Go, PHP, Markdown, YAML, etc.).
- Usar `@codemirror/legacy-modes` para los lenguajes que ya lo tengan.
- Para los lenguajes heredados sin paquete, crear un `StreamLanguage` genérico guiado por el JSON de NotepadNext: comentarios, cadenas, números, palabras clave y grupos de palabras clave. Así los 88 lenguajes tienen al menos resaltado básico y editable.
- Lenguajes nuevos: gramática propia o paquete de CodeMirror; TS/JSX/TOML/Dockerfile/Markdown como prioridad.
- Cada token de CodeMirror se mapea a un rol semántico; el estilo se aplica con clases CSS y variables por lenguaje en el contenedor del editor (`--lang-keyword`, `--lang-string`, etc.). Esto permite color por lenguaje sin recompilar temas.
- Si la prueba de CodeMirror no cumple cobertura, rendimiento o estabilidad, evaluar Monaco como plan B. La decisión se toma al final de la Fase 2 y queda registrada en `docs/decision-editor.md`.

---

## 5. Arquitectura propuesta

### 5.1 Estructura del repositorio

```text
NextPad/
├─ package.json, vite.config.ts, tsconfig.json
├─ src/
│  ├─ app/                 arranque, layout, atajos globales
│  ├─ editor/              CodeMirror, documento, pestañas, divisiones
│  ├─ languages/           registro, detección, roles, cargadores
│  ├─ themes/              tokens, generación de CSS, temas integrados
│  ├─ components/          controles propios (título, barra, diálogos, paneles)
│  ├─ stores/              Zustand: documentos, ajustes, tema, búsqueda, UI
│  ├─ commands/            paleta de comandos, atajos, acciones
│  ├─ i18n/                español e inglés inicialmente
│  └─ styles/              tokens CSS y estilos base
├─ src-tauri/
│  ├─ src/                 ventana, materiales, instancia única, comandos
│  ├─ capabilities/        permisos Tauri acotados
│  └─ tauri.conf.json
├─ crates/
│  └─ nextpad-core/        archivos, codificación, ajustes, sesión, búsqueda, formato
├─ languages/              JSON extraídos y fichas de lenguajes
├─ themes/                 temas integrados JSON
├─ tests/fixtures/         muestras de lenguajes y archivos de prueba
├─ scripts/                extracción, generación y empaquetado
└─ docs/                   decisiones, arquitectura, pruebas
```

### 5.2 Núcleo Rust (`nextpad-core`)

- `files`: leer/escribir con detección de codificación, BOM y EOL; guardado atómico (archivo temporal + reemplazo); permisos de solo lectura.
- `workspace`: listar carpeta, buscar en archivos por texto/regex, filtros de extensión.
- `settings`: cargar/guardar ajustes, temas, atajos y sesión; modo portátil.
- `languages`: registro de lenguajes, detección por extensión, nombre y primera línea; resolver conflictos como `.tex`.
- `format`: registro de formateadores externos, ejecución con límite de tiempo/tamaño y salida de errores.
- `backup`: autoguardado y recuperación de documentos sin guardar.
- `lua` (P3): embebido con `mlua` solo si se decide mantener compatibilidad Lua.

Comandos Tauri iniciales (contratos tipados en `src/lib/ipc.ts` o generados):

- `read_file`, `write_file`, `save_file_as`, `file_metadata`.
- `list_directory`, `search_in_files`.
- `load_settings`, `save_settings`, `load_theme`, `save_theme`, `export_theme`, `import_theme`.
- `load_session`, `save_session`, `write_recovery`, `clear_recovery`.
- `list_formatters`, `run_formatter`.
- `open_external_url`.

### 5.3 Editor y documentos

- Un `DocumentStore` por archivo abierto: id, ruta, texto CodeMirror, codificación, EOL, BOM, versión, modificado, solo lectura.
- Cada panel visible crea un `EditorView` conectado al mismo documento; las divisiones comparten documento y se sincronizan por transacciones.
- La UI no guarda el texto en React; el texto vive en CodeMirror. Zustand solo guarda metadatos y estado de UI.
- Búsqueda y reemplazo: panel propio, resaltado en el editor, regex con opciones Aa/abajo/arriba/palabra completa; búsqueda en pestañas y carpeta vía Rust.
- Límites de archivo: mostrar aviso y modo sin resaltado por encima de un umbral configurable (por ejemplo 20 MB), para no congelar la interfaz.
- Autoguardado y recuperación: guardar copia en `%APPDATA%/NextPad/backups/`; al reiniciar ofrecer restaurar.

### 5.4 Ventana, materiales y diálogos

- Ventana sin marco con barra propia: icono, menús, título, pestañas, botones minimizar/maximizar/cerrar; zona de arrastre con `data-tauri-drag-region`.
- Materiales: Mica/Mica Alt/Acrílico nativos en Windows 11; en Windows 10 intentar `SetWindowCompositionAttribute` o usar Difuso/Sólido. El fondo HTML debe ser transparente (`html`, `body` y contenedor raíz) y cada superficie pinta su propio color.
- **Prueba temprana obligatoria:** confirmar en Windows que WebView2 deja ver el material con la ventana transparente. Si no funciona, usar Difuso/Sólido como respaldo y documentarlo.
- Tinte y opacidad del material configurables, igual que en el NextPad Qt.
- Esquinas redondeadas y sombra de ventana; en maximizado, esquinas rectas.
- Todos los diálogos son componentes React propios (preferencias, buscar, confirmar, formularios) con barra integrada y botón cerrar; no usar diálogos nativos de Windows salvo el selector de archivos.
- Animaciones: apertura de pestaña 120–160 ms, paneles/diálogos 160–200 ms, cambio de tema 250 ms; todo desactivable y respeta `prefers-reduced-motion`.
- Alto DPI, múltiples monitores, snap de Windows y opción "usar marco nativo" como respaldo.

---

## 6. Fases de implementación

Cada fase termina con: `npm run typecheck`, `npm run build`, `cargo test`, `npm test` y una prueba manual corta en Windows. No se avanza a la otra fase si falla la anterior.

### Fase 0 — Repositorio y esqueleto (2–4 días)

1. Crear una carpeta local nueva para la versión Tauri (por ejemplo `E:\IA\Freebuff\NextPadTauri`) sin tocar el fork Qt actual; inicializar git y apuntar `origin` a `https://github.com/jupaman-GH/NextPad` (primer push solo cuando el usuario lo pida).
2. Crear licencia GPL-3.0, `README.md`, `docs/` y copiar este plan como `PLAN.md`.
3. Inicializar Tauri 2 + React 19 + TypeScript + Vite; configurar scripts `dev`, `build`, `typecheck`, `test`.
4. Crear workspace Rust `src-tauri` + `crates/nextpad-core`; agregar `tauri-plugin-single-instance`.
5. Ventana mínima con título propio y material Sólido; comandos `read_file` y `write_file` que abran y guarden un archivo de texto.
6. Configurar Vitest y una prueba Rust de archivos (codificación, BOM, EOL, guardado atómico).

**Aceptación:** `npm run typecheck`, `npm run build`, `cargo test` y `npm test` pasan; la app abre, edita y guarda un `.txt`; una segunda instancia no duplica la ventana.

### Fase 1 — Núcleo de archivos, ajustes y sesión (3–5 días)

1. Implementar en Rust: lectura con detección de codificación, BOM, EOL, escritura atómica, solo lectura, metadatos.
2. Ajustes en JSON: tema, fuente, tamaño, wrap, barra de estado, recientes, opciones de archivo; modo portátil.
3. Sesión: guardar y restaurar pestañas abiertas, archivo activo, cursores y división básica.
4. Recientes y recuperación de archivos sin guardar.
5. Pruebas Rust con archivos UTF-8, UTF-16, ANSI, BOM, EOL mixto y archivos de solo lectura.

**Aceptación:** cerrar y reabrir restaura las pestañas; un archivo con BOM/EOL se guarda sin alterar su formato; las pruebas Rust pasan.

### Fase 2 — Editor MVP con CodeMirror 6 (1–2 semanas)

1. Integrar CodeMirror 6: números de línea, resaltado de selección, cursor, historial, multi-cursor, plegado y búsqueda básica.
2. Modelo de pestañas: nueva, abrir, cerrar, cerrar otras, archivo modificado, guardar, guardar como, guardar todo, arrastrar y soltar.
3. Opciones: wrap, zoom, espacios visibles, guías de indentación, fin de línea, ir a línea.
4. Barra de estado: lenguaje, longitud, líneas, cursor, selección, EOL, codificación, insertar/sobrescribir.
5. Prueba de rendimiento con 10 MB y 100 MB; medir apertura, escritura y desplazamiento. Decidir CodeMirror o Monaco y documentar la decisión.
6. Pruebas Vitest de documentos/atajos y prueba manual de edición.

**Aceptación:** abrir, editar y guardar varios archivos, con pestañas, deshacer y búsqueda básica; escribir en un archivo de 10 MB sigue siendo usable; los tests pasan.

### Fase 3 — Lenguajes, roles y temas (1–2 semanas)

1. Crear el extractor de los 88 Lua de NotepadNext y generar `languages/*.json`; registrar origen GPL en `NOTICE`.
2. Completar el mapa de roles para el 100 % de los estilos (hoy hay 79 lenguajes con estilos sin rol). Agregar prueba que falle si queda alguno sin asignar.
3. Cargador de lenguajes de CodeMirror: paquetes oficiales, modos legacy y tokenizador genérico guiado por los JSON.
4. Agregar lenguajes faltantes P0: TypeScript/JSX/TSX, TOML, Dockerfile, detección por nombre (`Makefile`, `.env`, `.gitignore`, `.editorconfig`, `Dockerfile`), JSONC/JSON5/JSONL, CSV/TSV.
5. Lenguajes incrustados: CSS/JS en HTML, PHP en HTML, código en Markdown; resolver `.tex` (LaTeX vs TeX).
6. Modelo de color por lenguaje: paleta original clara + paleta oscura/alto contraste; roles completos; override por usuario.
7. Editor de temas: lista de temas, crear/duplicar/importar/exportar, vista previa real, pestañas Interfaz / Material / Editor / Lenguajes / Efectos; aplicar en vivo y guardar.
8. Pruebas: fixture por lenguaje, snapshot de roles, validación de contraste y prueba manual con al menos C++, TypeScript, Python, JSON, Markdown, HTML, CSS y Rust.

**Aceptación:** los 88 lenguajes abren con resaltado y roles completos; cambiar tema o color de un lenguaje se ve al instante en todos los editores y persiste al reiniciar; no quedan estilos sin rol.

### Fase 4 — Shell visual, materiales y diálogos (5–8 días)

1. Aplicar tokens visuales del NextPad actual: superficies, bordes, acento, tipografía, radios, sombras.
2. Barra de título propia con menús, icono, título, pestañas y controles de ventana; arrastrar, maximizar, doble clic, snap y redimensionar.
3. Materiales: Sólido primero; luego Mica/Mica Alt/Acrílico en Windows 11, prueba real con WebView2 transparente; Windows 10 y fallback con Difuso/Sólido.
4. Tinte y opacidad configurables; esquinas redondeadas; maximizado sin esquinas.
5. Diálogos propios con barra integrada: Preferencias, Buscar/Reemplazar, Acerca de, confirmaciones; todos con esquinas redondeadas y cierre por Escape.
6. Animaciones con Motion y respeto de movimiento reducido; tema claro/oscuro/alto contraste; cambio rápido de tema.
7. Pruebas manuales en Windows 10/11, DPI 100–200 %, dos monitores y maximizado.

**Aceptación:** la ventana principal y todos los diálogos tienen el aspecto definido, los materiales se ven de verdad en Windows 11, los clics se reciben en toda la ventana y la interfaz no se rompe al redimensionar ni cambiar de monitor.

### Fase 5 — Paneles, navegación y productividad visual (1–2 semanas)

1. Paneles laterales redimensionables: Folder as Workspace, Search Results, Esquema (outline) y Vista previa de Markdown.
2. Apertura rápida de archivos (Ctrl+P) y paleta de comandos (Ctrl+Shift+P).
3. Minimapa, barra de migas, pestañas fijadas y vista previa al abrir desde el árbol.
4. Validación y árbol plegable para JSON/YAML/XML.
5. Selector de color inline (muestras en CSS/HTML/config), pegar como texto plano y pegar con formato.
6. Cierre automático de pares, autocompletado por palabras y snippets personales.
7. Pruebas de teclado y pruebas Vitest de comandos y filtros.

**Aceptación:** navegar una carpeta, abrir archivos con Ctrl+P, buscar en resultados, ver el esquema y previsualizar Markdown funciona sin bloquear la edición; las pruebas pasan.

### Fase 6 — Búsqueda, reemplazo y edición avanzada (5–8 días)

1. Panel Buscar/Reemplazar completo: literal, regex, mayúsculas, palabra completa, selección, envolver, dirección, reemplazar todo.
2. Buscar en todas las pestañas abiertas y en carpeta/workspace con filtros de extensión y resultados agrupados.
3. Quick Find y resaltado de coincidencias.
4. Marcadores, editar columnas y comparar dos archivos (diff).
5. Pruebas Rust de búsqueda/reemplazo y fixtures con regex; pruebas de UI.

**Aceptación:** buscar y reemplazar en un documento y en una carpeta da resultados correctos y deshacibles; el diff entre dos archivos funciona; las pruebas pasan.

### Fase 7 — Formateo, macros, EditorConfig y recuperación (1–2 semanas)

1. Registro de formateadores externos (clang-format, prettier, black/ruff, rustfmt, gofmt, stylua, sql-formatter, xmllint, php-cs-fixer) con detección de ejecutable y ruta manual.
2. Comandos "Formatear documento" y "Formatear selección"; opciones "al guardar" y "al abrir" (en memoria, desactiva por defecto); límite de tiempo/tamaño; una sola acción de deshacer; aviso si falta el formateador.
3. EditorConfig: leer al abrir, aplicar espacio/tab, tamaño, EOL y espacios finales; detectar indentación del archivo.
4. Macros: grabar, reproducir, detener, editar pasos, guardar y cargar en JSON.
5. Autoguardado configurable y recuperación ante cierre inesperado.
6. Pruebas con formateadores simulados y pruebas Rust de EditorConfig.

**Aceptación:** formatear un `.rs`, `.py` o `.cpp` con la herramienta instalada cambia el texto en una sola acción de deshacer; sin herramienta no cambia nada y avisa; macros y recuperación funcionan.

### Fase 8 — Funcionalidades extra P1/P2/P3 (incremental)

Orden recomendado, cada bloque independiente y con prueba propia:

1. Comparar archivos y esquema de símbolos (si no quedaron cerrados en Fase 5/6).
2. Validación JSON/YAML/XML y vista previa Markdown ampliada.
3. Snippets, pestañas fijadas, selector de color inline y pegar con formato.
4. Interruptor rápido claro/oscuro en la barra de estado.
5. Corrector ortográfico en texto plano/Markdown.
6. Asociaciones de archivos, menú contextual de Windows y modo portátil.
7. Importar ajustes de Notepad++ (`config.xml`, `stylers.xml`).
8. Git mínimo: estado y diff de línea.
9. LSP opcional (autocompletado y diagnósticos reales).
10. Sincronización/exportación de ajustes y temas.
11. Lua scripting con `mlua`, solo si se mantiene la compatibilidad con las extensiones de NotepadNext.
12. Accesibilidad completa: navegación por teclado, alto contraste, anuncios para lector de pantalla.

**Aceptación:** cada bloque se entrega con su prueba y no rompe las fases anteriores.

### Fase 9 — Calidad, rendimiento y distribución (1–2 semanas)

1. Pruebas E2E de los flujos principales: abrir/editar/guardar, búsqueda, temas, pestañas, panel de carpeta, recuperación.
2. Rendimiento: arranque, apertura de 10 MB y 100 MB, uso de memoria, escritura fluida; corregir regresiones.
3. Revisión de accesibilidad (teclado, foco, contraste, zoom 200 %).
4. Traducciones español/inglés y estructura para más idiomas.
5. Instalador MSI/NSIS, ZIP portátil, iconos, asociaciones, firma de código si aplica.
6. Documentación de usuario y de desarrollo; `THIRD_PARTY_NOTICES`.
7. Publicación de la primera versión en el repositorio destino cuando el usuario lo pida.

**Aceptación:** instalador y portátil funcionan en una máquina limpia; la batería de pruebas pasa; el rendimiento cumple los objetivos medidos.

---

## 7. Pruebas por fase

- **Rust:** `cargo test` en cada cambio de `nextpad-core`; archivos de prueba para codificaciones, EOL, BOM, búsqueda, formato y sesión.
- **Frontend:** Vitest para detectores de lenguaje, roles, resolución de colores, stores, comandos y utilidades.
- **Lenguajes:** un fixture por lenguaje; snapshot de tokens y roles; prueba de que no hay estilos sin rol; validación de contraste de temas.
- **UI:** Playwright contra el frontend con IPC simulado para flujos de React; prueba manual en Tauri para ventana, materiales, diálogos y archivos reales.
- **Manual por fase:** lista corta de comprobaciones en Windows (abrir, editar, guardar, cambiar tema, redimensionar, maximizar, instancia única).
- **Criterio de cierre de fase:** typecheck + build + cargo test + vitest + prueba manual pasan; se registra en `docs/estado-fases.md`.

---

## 8. Riesgos y decisiones pendientes

1. **Transparencia de WebView2 con Mica/Acrílico:** es el riesgo visual principal. Se prueba en Fase 4; si falla, fallback Difuso/Sólido y se documenta.
2. **Cobertura de CodeMirror:** algunos lenguajes exóticos no tendrán gramática propia; el tokenizador genérico cubre lo básico. La prueba de rendimiento de Fase 2 decide si se queda CodeMirror o se pasa a Monaco.
3. **Licencia GPL-3.0:** el repositorio destino debe publicarse bajo GPL-3.0 con avisos de NotepadNext. No copiar código Qt ni recursos con otra licencia.
4. **Alcance:** no intentar replicar cada opción de NotepadNext en el MVP. Primero archivos, editor, lenguajes, temas y shell; después el resto.
5. **Lua:** la consola Lua y los scripts de usuario son una función grande; se decide entre `mlua` o dejar solo el sistema JSON/TS. No bloquea las primeras fases.
6. **Formateadores externos:** dependen de programas instalados; siempre deben ser opcionales y avisar cuando falten.
7. **Tamaño de archivos:** los archivos muy grandes pueden superar al editor web; debe existir un umbral de modo plano y avisos.
8. **Repositorio destino vacío:** no tiene commits todavía. El primer push se hace cuando el usuario lo confirme.
9. **Carpeta local:** el fork Qt actual no se toca; la versión Tauri se desarrolla en una carpeta nueva y luego se publica en el repositorio destino.

---

## 9. Primer bloque de implementación recomendado

Al aprobar este plan, empezar por la **Fase 0** en este orden:

1. Crear la carpeta local nueva y el repositorio git con remoto `https://github.com/jupaman-GH/NextPad`.
2. Agregar licencia, README, `docs/` y este plan como `PLAN.md`.
3. Crear el esqueleto Tauri 2 + React 19 + TypeScript + Vite + Vitest.
4. Crear `crates/nextpad-core` con lectura/escritura de archivos y sus pruebas.
5. Lograr una ventana Sólida con barra propia, abrir/guardar un `.txt` y comprobar instancia única.
6. Verificar `npm run typecheck`, `npm run build`, `cargo test` y `npm test`; mostrar el resultado al usuario antes de seguir con la Fase 1.

---

## Anexo A — Inventario completo de lenguajes de NotepadNext

Generado desde `src/languages/*.lua` del fork local. "Sin rol actual" cuenta estilos de ese lenguaje cuyo nombre no reconoce el `RoleMap` actual.

| Lenguaje | Archivo | Lexer | Extensiones | Estilos | Sin rol actual |
|---|---|---|---|---:|---:|
| Abaqus | `abaqus.lua` | `abaqus` | inp | 8 | 3 |
| ActionScript | `actionscript.lua` | `cpp` | as, mx | 19 | 3 |
| ADA | `ada.lua` | `ada` | ada, ads, adb | 10 | 2 |
| ASN.1 | `asn1.lua` | `asn1` | mib | 11 | 8 |
| asp | `asp.lua` | `asp` | asp | 8 | 4 |
| Assembly | `asm.lua` | `asm` | asm | 14 | 6 |
| autoIt | `autoit.lua` | `autoit` | au3 | 15 | 6 |
| AviSynth | `avs.lua` | `avs` | avs, avsi | 16 | 13 |
| BaanC | `baanc.lua` | `baanc` | bc, cln | 25 | 16 |
| bash | `bash.lua` | `bash` | bash, sh, bsh, csh, bash_profile, bashrc, profile | 14 | 5 |
| Batch | `batch.lua` | `batch` | bat, cmd, nt | 8 | 3 |
| BlitzBasic | `blitzbasic.lua` | `blitzbasic` | bb | 14 | 6 |
| C | `c.lua` | `cpp` | c, lex | 18 | 2 |
| C# | `cs.lua` | `cpp` | cs | 18 | 2 |
| C++ | `cpp.lua` | `cpp` | cpp, cxx, cc, h, hh, hpp, hxx, ino | 19 | 2 |
| Caml | `caml.lua` | `caml` | ml, mli, sml, thy | 15 | 4 |
| CMakeFile | `cmake.lua` | `cmake` | cmake | 15 | 12 |
| COBOL | `cobol.lua` | `cobol` | cbl, cbd, cdb, cdc, cob, cpy, copy, lst | 15 | 1 |
| CoffeeScript | `coffeescript.lua` | `coffeescript` | coffee, litcoffee | 20 | 6 |
| Csound | `csound.lua` | `csound` | orc, sco, csd | 16 | 11 |
| CSS | `css.lua` | `css` | css | 13 | 0 |
| CUE Sheet | `cue.lua` | `conf` | cue | 10 | 3 |
| D | `d.lua` | `d` | d | 22 | 9 |
| DIFF | `diff.lua` | `diff` | diff, patch | 7 | 5 |
| Dos Style | `nfo.lua` | `nfo` | nfo | 1 | 0 |
| Erlang | `erlang.lua` | `erlang` | erl, hrl | 26 | 21 |
| ESCRIPT | `escript.lua` | `escript` | src, em | 12 | 7 |
| extended crontab | `nncrontab.lua` | `nncrontab` | tab, spf | 11 | 6 |
| Forth | `forth.lua` | `forth` | forth | 12 | 7 |
| Fortran (fixed form) | `fortran77.lua` | `fortran77` | f77 | 14 | 4 |
| Fortran (free form) | `fortran.lua` | `fortran` | f, for, f90, f95, f2k, f23 | 14 | 4 |
| FreeBasic | `freebasic.lua` | `freebasic` | bas, bi | 15 | 6 |
| Go | `go.lua` | `cpp` | go | 19 | 2 |
| GUI4CLI | `gui4cli.lua` | `gui4cli` | — | 10 | 4 |
| Haskell | `haskell.lua` | `haskell` | hs, lhs, las | 17 | 9 |
| HTML | `html.lua` | `hypertext` | html, htm, shtml, shtm, xhtml, xht, hta, vue | 18 | 0 |
| ini file | `ini.lua` | `props` | ini, inf, url, wer | 6 | 4 |
| InnoSetup | `inno.lua` | `inno` | iss | 13 | 7 |
| Intel HEX | `ihex.lua` | `ihex` | hex | 18 | 17 |
| Java | `java.lua` | `cpp` | java | 17 | 2 |
| JavaScript | `javascript.lua` | `cpp` | js, mjs, cjs, jsm, jsx, ts, tsx | 17 | 3 |
| JSON | `json.lua` | `json` | json | 14 | 1 |
| KiXtart | `kix.lua` | `kix` | kix | 10 | 2 |
| LaTeX | `latex.lua` | `latex` | tex, sty | 13 | 12 |
| Less | `less.lua` | `css` | less | 13 | 0 |
| LISP | `lisp.lua` | `lisp` | lsp, lisp | 11 | 5 |
| Lua | `lua.lua` | `lua` | lua | 16 | 1 |
| Makefile | `makefile.lua` | `makefile` | mak, mk | 7 | 2 |
| Markdown | `markdown.lua` | `markdown` | md, markdown | 20 | 0 |
| Matlab | `matlab.lua` | `matlab` | m | 9 | 2 |
| MMIXAL | `mmixal.lua` | `mmixal` | mms | 18 | 13 |
| Nimrod | `nimrod.lua` | `nimrod` | nim | 16 | 12 |
| Nix | `nix.lua` | `nix` | nix | 16 | 10 |
| NSIS | `nsis.lua` | `nsis` | nsi, nsh | 19 | 14 |
| Objective-C | `objc.lua` | `objc` | mm | 18 | 3 |
| OScript | `oscript.lua` | `oscript` | osx | 19 | 16 |
| Pascal | `pascal.lua` | `pascal` | pas, pp, p, inc, lpr | 14 | 2 |
| Perl | `perl.lua` | `perl` | pl, pm, plx | 20 | 11 |
| PHP | `php.lua` | `hypertext` | php, php3, php4, php5, phps, phpt, phtml | 12 | 7 |
| Postscript | `postscript.lua` | `postscript` | ps | 16 | 12 |
| PowerShell | `powershell.lua` | `powershell` | ps1, psm1 | 14 | 6 |
| Properties file | `props.lua` | `props` | properties | 6 | 4 |
| PureBasic | `purebasic.lua` | `purebasic` | pb | 15 | 6 |
| Python | `python.lua` | `python` | py, pyw | 19 | 2 |
| R | `r.lua` | `r` | r, s, splus | 11 | 2 |
| RC | `rc.lua` | `rc` | rc | 18 | 2 |
| REBOL | `rebol.lua` | `rebol` | r2, r3, reb | 29 | 25 |
| registry | `registry.lua` | `registry` | reg | 14 | 11 |
| Ruby | `ruby.lua` | `ruby` | rb, rbw | 21 | 14 |
| Rust | `rust.lua` | `rust` | rs | 25 | 0 |
| S-Record | `srec.lua` | `srec` | mot, srec | 18 | 17 |
| Scheme | `scheme.lua` | `scheme` | scm, smd, ss | 11 | 5 |
| SCSS | `scss.lua` | `css` | scss | 13 | 0 |
| Smalltalk | `smalltalk.lua` | `smalltalk` | st | 17 | 12 |
| spice | `spice.lua` | `spice` | scp, out | 9 | 4 |
| SQL | `sql.lua` | `sql` | sql | 11 | 1 |
| Swift | `swift.lua` | `swift` | swift | 18 | 2 |
| TCL | `tcl.lua` | `tcl` | tcl | 16 | 7 |
| Tektronix extended HEX | `tehex.lua` | `tehex` | tek | 14 | 13 |
| TeX | `tex.lua` | `tex` | tex | 6 | 4 |
| Text | `text.lua` | `null` | ,
     | 1 | 0 |
| txt2tags | `txt2tags.lua` | `txt2tags` | t2t | 26 | 24 |
| VB / VBS | `vb.lua` | `vb` | vb, vbs | 8 | 2 |
| Verilog | `verilog.lua` | `verilog` | v, sv, vh, svh | 13 | 3 |
| VHDL | `vhdl.lua` | `vhdl` | vhd, vhdl | 15 | 7 |
| Visual Prolog | `visualprolog.lua` | `visualprolog` | pro, cl, i, pack, ph | 23 | 15 |
| XML | `xml.lua` | `xml` | xml, xaml, xsl, xslt, xsd, xul, kml, svg, mxml, xsml, wsdl, xlf, xliff, xbl, sxbl, sitemap, gml, gpx, plist, vcproj, vcxproj, csproj, csxproj, vbproj, dbproj | 15 | 1 |
| YAML | `yaml.lua` | `yaml` | yml, yaml | 9 | 0 |
