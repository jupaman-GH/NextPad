; NextPad: ganchos del instalador NSIS (Tauri 2).
;
; Solo se ejecutan durante la instalacion y la desinstalacion. Escriben y
; borran unicamente claves HKCU (instalacion por usuario actual), nunca HKLM
; ni HKCR. Las asociaciones de archivos las registra Tauri con
; `bundle.fileAssociations` y las quita al desinstalar.

!macro NextPadContextMenu
  ; Menu contextual de cualquier archivo: "Abrir con NextPad".
  WriteRegStr HKCU "Software\Classes\*\shell\NextPad" "" "Abrir con NextPad"
  WriteRegStr HKCU "Software\Classes\*\shell\NextPad" "Icon" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\NextPad" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\*\shell\NextPad\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Se ejecuta cuando ya se copiaron los archivos y las asociaciones.
  !insertmacro NextPadContextMenu
  ; Guarda el idioma elegido en el instalador para el primer inicio de la app.
  IfFileExists "$APPDATA\NextPad\settings.json" nextpad_lang_done
    StrCmp $LANGUAGE 1033 0 nextpad_lang_es
      StrCpy $R9 "en"
      Goto nextpad_lang_write
    nextpad_lang_es:
      StrCpy $R9 "es"
    nextpad_lang_write:
      CreateDirectory "$APPDATA\NextPad"
      FileOpen $R8 "$APPDATA\NextPad\installer-language.txt" w
      FileWrite $R8 $R9
      FileClose $R8
  nextpad_lang_done:
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Quita el menu contextual antes de borrar los archivos.
  DeleteRegKey HKCU "Software\Classes\*\shell\NextPad"
  Delete "$APPDATA\NextPad\installer-language.txt"
!macroend
