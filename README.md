# NextPad

English | [Español](README.es.md)

Desktop notepad and code editor for Windows, built with **Tauri 2 + React 19 + TypeScript + Rust**.

This repository is the own version of NextPad. It takes the NotepadNext fork (C++/Qt) as a functional reference and follows the migration plan in [`PLAN.md`](PLAN.md).

## Current status: version 0.8.0

- Tauri 2 + React 19 + TypeScript + Vite skeleton.
- Rust core `crates/nextpad-core`: read and save files with UTF-8/UTF-16, BOM, line endings and atomic save.
- Frameless window with its own title bar (Solid theme).
- Open, save and save as `.txt`, with shortcuts `Ctrl+O`, `Ctrl+S` and `Ctrl+Shift+S`.
- Single instance: a second instance focuses the open window and forwards files to it.
- Rust and Vitest tests.
- Quick access toolbar, persistent side panel and automatic update from GitHub Releases.

## Screenshots

Code format and language detection:

![Code format and language detection](assets/screenshot-code-format.png)

Theme editor with acrylic material:

![Theme editor](assets/screenshot-theme-editor.png)

## Install and updates

Download `NextPad_0.8.0_x64-setup.exe` from [Releases](https://github.com/jupaman-GH/NextPad/releases). The app checks for a new version at start and installs it in passive mode with a progress bar. To sign a new build, you need the updater private key (`TAURI_SIGNING_PRIVATE_KEY`); it is not stored in the repository.

## Requirements

- Node.js 20 or higher
- Stable Rust (MSVC on Windows)
- WebView2 (comes with Windows 11 and updated Windows 10)

## Development

```bash
npm install
npm run app:dev        # starts Vite + Tauri in development mode
npm run typecheck      # checks TypeScript
npm run build          # builds the frontend
npm test               # Vitest tests
cargo test --manifest-path crates/nextpad-core/Cargo.toml
```

## Structure

```text
src/                 React interface
src-tauri/           Tauri layer, commands and window
crates/nextpad-core/ Rust core for files
docs/                decisions and phase status
PLAN.md              full migration plan
```

## Donations

I am developing several more pieces of software that try to make everyone's daily life easier. Every software under development will be free. Donating is the real way for every coin the developer receives to be because they truly deserve it, given voluntarily. THANK YOU!

[![ko-fi](assets/ko-fi-logomark.webp)](https://ko-fi.com/friezasama) BUY ME A COFFEE

## License

GPL-3.0-o-later. See [`LICENSE`](LICENSE). NextPad derives its behavior and its language data from NotepadNext (GPL-3.0).
