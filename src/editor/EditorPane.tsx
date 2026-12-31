import { useEffect, useRef } from 'react';
import type { EditorManager, PaneHandle } from './CodeEditor';

interface Props {
  manager: EditorManager;
  tabId: string;
  label: string;
}

/** Un panel de edición de CodeMirror. Puede haber dos paneles del mismo documento. */
export function EditorPane({ manager, tabId, label }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<PaneHandle | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const handle = manager.attachPane(host, tabId);
    handleRef.current = handle;
    return () => {
      handle.dispose();
      handleRef.current = null;
    };
    // Se conecta una vez por panel; el cambio de pestaña se hace en el efecto siguiente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager]);

  useEffect(() => {
    handleRef.current?.setTab(tabId);
  }, [tabId]);

  return <div ref={hostRef} className="editor-pane" role="textbox" aria-label={label} />;
}
