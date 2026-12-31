import { EditorManager, editorOptionsFromSettings } from '../../src/editor/CodeEditor';

const out = document.getElementById('out') as HTMLPreElement;
const host = document.getElementById('host') as HTMLDivElement;

function log(line: string) {
  out.textContent += `\n${line}`;
}

const OPTIONS = editorOptionsFromSettings({
  editorFont: 'Cascadia Mono',
  editorFontSize: 14,
  wordWrap: false,
  tabSize: 4,
  showWhitespace: false,
  indentGuides: true,
});

function makeText(targetBytes: number): string {
  const line = 'const mensaje = "hola mundo"; // linea de prueba 0123456789 abcdefghijklmnopqrstuvwxyz\n';
  const times = Math.ceil(targetBytes / line.length);
  return line.repeat(times).slice(0, targetBytes);
}

function measure(label: string, sizeBytes: number) {
  const text = makeText(sizeBytes);
  const manager = new EditorManager(OPTIONS, {
    onDocChanged: () => undefined,
    onCursor: () => undefined,
  });
  host.innerHTML = '';

  let start = performance.now();
  manager.ensureState('doc', text, false);
  const createMs = performance.now() - start;

  start = performance.now();
  const pane = manager.attachPane(host, 'doc');
  const view = pane.view;
  // Forzar cálculo de diseño y medición como al mostrar la ventana.
  void host.getBoundingClientRect();
  void view.contentHeight;
  const mountMs = performance.now() - start;

  const pos = Math.floor(view.state.doc.length / 2);
  start = performance.now();
  view.dispatch({ changes: { from: pos, insert: 'X' }, selection: { anchor: pos + 1 } });
  const editMs = performance.now() - start;

  start = performance.now();
  for (let index = 0; index < 50; index += 1) {
    view.dispatch({
      changes: { from: pos + 1 + index, insert: 'a' },
      selection: { anchor: pos + 2 + index },
      userEvent: 'input.type',
    });
  }
  const type50Ms = performance.now() - start;

  start = performance.now();
  view.scrollDOM.scrollTop = view.scrollDOM.scrollHeight / 2;
  view.scrollDOM.dispatchEvent(new Event('scroll'));
  void view.contentDOM.getBoundingClientRect();
  const scrollMidMs = performance.now() - start;

  start = performance.now();
  view.scrollDOM.scrollTop = view.scrollDOM.scrollHeight;
  view.scrollDOM.dispatchEvent(new Event('scroll'));
  void view.contentDOM.getBoundingClientRect();
  const scrollBottomMs = performance.now() - start;

  log(
    `${label} | bytes=${sizeBytes} chars=${view.state.doc.length} lines=${view.state.doc.lines}` +
      ` | create=${createMs.toFixed(1)}ms mount=${mountMs.toFixed(1)}ms` +
      ` edit=${editMs.toFixed(1)}ms type50=${type50Ms.toFixed(1)}ms` +
      ` scrollMid=${scrollMidMs.toFixed(1)}ms scrollBottom=${scrollBottomMs.toFixed(1)}ms`,
  );
  pane.dispose();
}

try {
  measure('10MB', 10 * 1024 * 1024);
  measure('100MB', 100 * 1024 * 1024);
  log('FIN');
} catch (error) {
  log(`ERROR: ${String(error)}`);
}
