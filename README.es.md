# NextPad

[English](README.md) | Español

Bloc de notas y editor de código de escritorio para Windows, hecho con **Tauri 2 + React 19 + TypeScript + Rust**.

Este repositorio es la versión propia de NextPad. Toma como referencia funcional el fork de NotepadNext (C++/Qt) y sigue el plan de migración de [`PLAN.md`](PLAN.md).

## Estado actual: versión 1.0.2

- Esqueleto Tauri 2 + React 19 + TypeScript + Vite.
- Núcleo Rust `crates/nextpad-core`: leer y guardar archivos con UTF-8/UTF-16, BOM, fin de línea y guardado atómico.
- Ventana sin marco con barra de título propia (tema Sólido).
- Abrir, guardar y guardar como `.txt`, con atajos `Ctrl+O`, `Ctrl+S` y `Ctrl+Shift+S`.
- Instancia única: una segunda instancia enfoque la ventana abierta y le reenvía archivos.
- Pruebas Rust y Vitest.
- Barra de accesos rápidos, panel lateral persistente y actualización automática desde GitHub Releases.

## Capturas

Formato de código y detección de lenguaje:

![Formato de código y detección de lenguaje](assets/screenshot-code-format.png)

Editor de temas con material acrílico:

![Editor de temas](assets/screenshot-theme-editor.png)

## Instalación y actualizaciones

Descarga `NextPad_1.0.2_x64-setup.exe` en [Releases](https://github.com/jupaman-GH/NextPad/releases). La app comprueba al iniciar si hay una versión nueva y la instala en modo pasivo con barra de progreso. Para firmar una compilación nueva se necesita la clave privada del actualizador (`TAURI_SIGNING_PRIVATE_KEY`); no se guarda en el repositorio.

## Requisitos

- Node.js 20 o superior
- Rust estable (MSVC en Windows)
- WebView2 (viene con Windows 11 y Windows 10 actualizado)

## Desarrollo

```bash
npm install
npm run app:dev        # inicia Vite + Tauri en modo desarrollo
npm run typecheck      # comprueba TypeScript
npm run build          # compila el frontend
npm test               # pruebas Vitest
cargo test --manifest-path crates/nextpad-core/Cargo.toml
```

## Estructura

```text
src/                 interfaz React
src-tauri/           capa Tauri, comandos y ventana
crates/nextpad-core/ núcleo Rust de archivos
docs/                decisiones y estado de fases
PLAN.md              plan completo de migración
```

## Donaciones

Estoy desarrollando varios softwares mas que intentan facilitar la vida diaria de cada uno. Todos los softwares en desarrollo serán gratuitos. La donación es la verdadera forma de que cada moneda que recibe el desarrollador es por que realmente se lo merece por ser de manera voluntaria. GRACIAS!

[![ko-fi](assets/ko-fi-logomark.webp)](https://ko-fi.com/friezasama) BUY ME A COFFEE

## Licencia

GPL-3.0-o-later. Ver [`LICENSE`](LICENSE). NextPad deriva su comportamiento y sus datos de lenguajes de NotepadNext (GPL-3.0).
