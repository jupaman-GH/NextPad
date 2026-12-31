//! Materiales de ventana de Windows: Mica, Mica Alt, Acrílico y ventana oscura.
//! En otros sistemas se usa el modo Sólido o Difuso que dibuja la interfaz.

/// Material que se pasa al backend de la ventana.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Backdrop {
    Solid,
    Mica,
    MicaAlt,
    Acrylic,
}

/// Convierte el nombre del material del tema en el tipo que entiende Rust.
/// Los valores desconocidos y `diffuse` caen a `solid` (la interfaz lo dibuja).
pub fn backdrop_for(material: &str) -> Backdrop {
    match material.trim().to_ascii_lowercase().as_str() {
        "mica" => Backdrop::Mica,
        "micaalt" => Backdrop::MicaAlt,
        "acrylic" => Backdrop::Acrylic,
        _ => Backdrop::Solid,
    }
}

#[cfg(windows)]
pub fn apply(
    window: &tauri::WebviewWindow,
    material: &str,
    dark: bool,
    maximized: bool,
) -> Result<(), String> {
    use std::ffi::c_void;
    use std::mem::size_of;

    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMSBT_MAINWINDOW, DWMSBT_NONE, DWMSBT_TABBEDWINDOW,
        DWMSBT_TRANSIENTWINDOW, DWMWCP_DONOTROUND, DWMWCP_ROUND, DWMWA_SYSTEMBACKDROP_TYPE,
        DWMWA_USE_IMMERSIVE_DARK_MODE, DWMWA_WINDOW_CORNER_PREFERENCE,
    };

    let handle = window
        .hwnd()
        .map_err(|error| format!("No se pudo obtener la ventana nativa: {error}"))?;

    unsafe {
        let dark_flag: i32 = if dark { 1 } else { 0 };
        let _ = DwmSetWindowAttribute(
            handle,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            &dark_flag as *const i32 as *const c_void,
            size_of::<i32>() as u32,
        );

        let corner = if maximized {
            DWMWCP_DONOTROUND
        } else {
            DWMWCP_ROUND
        };
        let _ = DwmSetWindowAttribute(
            handle,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner as *const _ as *const c_void,
            size_of::<windows::Win32::Graphics::Dwm::DWM_WINDOW_CORNER_PREFERENCE>() as u32,
        );

        let backdrop = match backdrop_for(material) {
            Backdrop::Solid => DWMSBT_NONE,
            Backdrop::Mica => DWMSBT_MAINWINDOW,
            Backdrop::MicaAlt => DWMSBT_TABBEDWINDOW,
            Backdrop::Acrylic => DWMSBT_TRANSIENTWINDOW,
        };
        DwmSetWindowAttribute(
            handle,
            DWMWA_SYSTEMBACKDROP_TYPE,
            &backdrop as *const _ as *const c_void,
            size_of::<windows::Win32::Graphics::Dwm::DWM_SYSTEMBACKDROP_TYPE>() as u32,
        )
        .map_err(|error| format!("No se pudo aplicar el material de ventana: {error}"))?;
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn apply(
    _window: &tauri::WebviewWindow,
    _material: &str,
    _dark: bool,
    _maximized: bool,
) -> Result<(), String> {
    Err("El material nativo de ventana no está disponible en este sistema.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_material_names_to_backdrops() {
        assert_eq!(backdrop_for("solid"), Backdrop::Solid);
        assert_eq!(backdrop_for("Mica"), Backdrop::Mica);
        assert_eq!(backdrop_for("micaAlt"), Backdrop::MicaAlt);
        assert_eq!(backdrop_for(" acrylic "), Backdrop::Acrylic);
        assert_eq!(backdrop_for("diffuse"), Backdrop::Solid);
        assert_eq!(backdrop_for("desconocido"), Backdrop::Solid);
    }
}
