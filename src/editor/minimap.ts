import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import type { Extension } from '@codemirror/state';

const MINIMAP_WIDTH = 84;
const MAX_DETAIL_LINES = 1500;
const MAX_COLUMNS = 110;
const PAD = 5;

function sampleLine(text: string): { first: number; last: number } | null {
  const limit = Math.min(text.length, MAX_COLUMNS * 2);
  let first = -1;
  let last = -1;
  for (let i = 0; i < limit; i += 1) {
    const code = text.charCodeAt(i);
    if (code !== 32 && code !== 9 && code !== 13) {
      if (first < 0) {
        first = i;
      }
      last = i;
    }
  }
  if (first < 0) {
    return null;
  }
  return { first: Math.min(first, MAX_COLUMNS), last: Math.min(last, MAX_COLUMNS) };
}

class MinimapPlugin {
  dom: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private viewport: HTMLDivElement;
  private view: EditorView;
  private frame = 0;
  private observer: ResizeObserver | null = null;
  private dragging = false;

  constructor(view: EditorView) {
    this.view = view;
    this.dom = document.createElement('div');
    this.dom.className = 'cm-minimap';
    this.dom.setAttribute('aria-hidden', 'true');
    this.canvas = document.createElement('canvas');
    this.dom.appendChild(this.canvas);
    this.viewport = document.createElement('div');
    this.viewport.className = 'cm-minimap-viewport';
    this.dom.appendChild(this.viewport);
    view.dom.appendChild(this.dom);

    this.dom.addEventListener('pointerdown', this.onPointerDown);
    this.dom.addEventListener('pointermove', this.onPointerMove);
    this.dom.addEventListener('pointerup', this.onPointerUp);
    this.dom.addEventListener('pointercancel', this.onPointerUp);
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.schedule());
      this.observer.observe(this.dom);
    }
    this.draw();
    this.positionViewport();
  }

  private onPointerDown = (event: PointerEvent) => {
    this.dragging = true;
    this.dom.setPointerCapture(event.pointerId);
    this.scrollToEvent(event);
  };

  private onPointerMove = (event: PointerEvent) => {
    if (this.dragging) {
      this.scrollToEvent(event);
    }
  };

  private onPointerUp = (event: PointerEvent) => {
    this.dragging = false;
    if (this.dom.hasPointerCapture(event.pointerId)) {
      this.dom.releasePointerCapture(event.pointerId);
    }
  };

  private scrollToEvent(event: PointerEvent) {
    const rect = this.dom.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(rect.height, 1)));
    const scroller = this.view.scrollDOM;
    const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = ratio * max;
  }

  private schedule() {
    if (this.frame) {
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
      this.positionViewport();
    });
  }

  private draw() {
    const width = this.dom.clientWidth || MINIMAP_WIDTH;
    const height = this.dom.clientHeight;
    if (height <= 0) {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    const context = this.canvas.getContext('2d');
    if (!context) {
      return;
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    const style = getComputedStyle(this.view.dom);
    const color = style.getPropertyValue('--editor-text').trim() || '#888888';
    context.fillStyle = color;
    context.globalAlpha = 0.5;

    const doc = this.view.state.doc;
    const lines = doc.lines;
    const usable = width - PAD * 2;
    const columnWidth = usable / MAX_COLUMNS;

    if (lines <= MAX_DETAIL_LINES) {
      const rowHeight = Math.min(3, height / Math.max(lines, 1));
      const barHeight = Math.max(1, rowHeight - 0.5);
      for (let number = 1; number <= lines; number += 1) {
        const line = doc.line(number);
        const sample = sampleLine(line.text);
        if (!sample) {
          continue;
        }
        const x = PAD + sample.first * columnWidth;
        const w = Math.max(1.5, (sample.last - sample.first + 1) * columnWidth);
        context.fillRect(x, (number - 1) * rowHeight, Math.min(w, usable), barHeight);
      }
    } else {
      const step = Math.ceil(lines / Math.max(height, 1));
      for (let number = 1; number <= lines; number += step) {
        const sample = sampleLine(doc.line(number).text);
        if (!sample) {
          continue;
        }
        const y = ((number - 1) / lines) * height;
        const x = PAD + sample.first * columnWidth;
        const w = Math.max(1.5, (sample.last - sample.first + 1) * columnWidth);
        context.fillRect(x, y, Math.min(w, usable), 1);
      }
    }
    context.globalAlpha = 1;
  }

  private positionViewport() {
    const scroller = this.view.scrollDOM;
    const total = Math.max(scroller.scrollHeight, 1);
    const heightPct = Math.min(100, (scroller.clientHeight / total) * 100);
    const topPct = Math.min(100 - heightPct, (scroller.scrollTop / total) * 100);
    this.viewport.style.height = `${Math.max(8, heightPct)}%`;
    this.viewport.style.top = `${Math.max(0, topPct)}%`;
  }

  update(update: ViewUpdate) {
    if (update.docChanged || update.geometryChanged) {
      this.schedule();
    } else if (update.viewportChanged) {
      this.positionViewport();
    }
  }

  destroy() {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
    }
    this.observer?.disconnect();
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    this.dom.removeEventListener('pointermove', this.onPointerMove);
    this.dom.removeEventListener('pointerup', this.onPointerUp);
    this.dom.removeEventListener('pointercancel', this.onPointerUp);
    this.dom.remove();
  }
}

/** Minimapa lateral del documento con indicador del área visible y clic para desplazar. */
export const minimapExtension: Extension = ViewPlugin.fromClass(MinimapPlugin);

/** Deja espacio a la derecha del texto para que el minimapa no lo tape. */
export const minimapSpacing: Extension = EditorView.theme({
  '.cm-content': { paddingRight: `${MINIMAP_WIDTH + 12}px` },
  '.cm-lineNumbers .cm-gutterElement': { paddingRight: '6px' },
});
