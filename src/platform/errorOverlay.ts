/**
 * On-screen error reporter. Testing happens on an iPad without a Mac, so Safari Web Inspector
 * is unavailable: uncaught errors and unhandled promise rejections are shown on screen instead,
 * with a Copy button so they can be pasted into a bug report.
 *
 * Plain DOM (not Preact) on purpose: it must still work if the UI layer itself fails.
 */
const OVERLAY_ID = 'ah-error-overlay';
const MAX_ENTRIES = 5;

export interface ErrorEntry {
  readonly message: string;
  readonly detail: string;
  readonly time: string;
}

export function describeError(reason: unknown): { message: string; detail: string } {
  if (reason instanceof Error) {
    return { message: `${reason.name}: ${reason.message}`, detail: reason.stack ?? '' };
  }
  if (typeof reason === 'string') return { message: reason, detail: '' };
  try {
    return { message: JSON.stringify(reason), detail: '' };
  } catch {
    return { message: String(reason), detail: '' };
  }
}

export function installErrorOverlay(win: Window = window): () => void {
  const doc = win.document;
  const entries: ErrorEntry[] = [];

  const render = (): void => {
    let root = doc.getElementById(OVERLAY_ID);
    if (!root) {
      root = doc.createElement('div');
      root.id = OVERLAY_ID;
      root.setAttribute('role', 'alert');
      root.setAttribute('data-allow-scroll', '');
      doc.body.appendChild(root);
    }
    root.replaceChildren();

    const header = doc.createElement('div');
    header.className = 'ah-error-header';
    const title = doc.createElement('strong');
    title.textContent = `Something went wrong (${entries.length})`;
    const copy = button(doc, 'Copy', () => {
      const text = entries.map((e) => `[${e.time}] ${e.message}\n${e.detail}`).join('\n\n');
      void win.navigator.clipboard?.writeText(text).catch(() => {});
    });
    const dismiss = button(doc, 'Dismiss', () => {
      entries.length = 0;
      root?.remove();
    });
    header.append(title, copy, dismiss);
    root.appendChild(header);

    for (const entry of entries) {
      const item = doc.createElement('pre');
      item.textContent = `[${entry.time}] ${entry.message}${entry.detail ? `\n${entry.detail}` : ''}`;
      root.appendChild(item);
    }
  };

  const report = (reason: unknown): void => {
    const { message, detail } = describeError(reason);
    entries.unshift({ message, detail, time: new Date().toLocaleTimeString() });
    entries.length = Math.min(entries.length, MAX_ENTRIES);
    render();
  };

  const onError = (e: ErrorEvent): void => report(e.error ?? e.message);
  const onRejection = (e: PromiseRejectionEvent): void => report(e.reason);

  win.addEventListener('error', onError);
  win.addEventListener('unhandledrejection', onRejection);
  return () => {
    win.removeEventListener('error', onError);
    win.removeEventListener('unhandledrejection', onRejection);
    doc.getElementById(OVERLAY_ID)?.remove();
  };
}

function button(doc: Document, label: string, onClick: () => void): HTMLButtonElement {
  const el = doc.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', onClick);
  return el;
}
