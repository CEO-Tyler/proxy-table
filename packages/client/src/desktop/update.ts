// The desktop app's update prompt. On start the shell asks GitHub Releases whether a newer version
// is out (packages/desktop: the updater plugin and its signing key). If one is, a small bar offers
// it; nothing is downloaded or installed until the player says so, and never in the middle of a
// game unless they choose to.

/** What the prompt needs from the shell, so the steps can be tested without one. */
export interface UpdateDeps {
  /** The newer version, or null when this one is current. */
  check(): Promise<{ version: string; install(): Promise<void> } | null>;
  restart(): Promise<void>;
}

/** What the prompt shows; the DOM version is `updateBar`. */
export interface UpdateView {
  offer(version: string, onInstall: () => void, onLater: () => void): void;
  working(text: string): void;
  failed(text: string): void;
  hide(): void;
}

/** Checks once, offers the update, and installs it when asked. Resolves when the check is done. */
export async function offerUpdate(deps: UpdateDeps, view: UpdateView): Promise<void> {
  let found: Awaited<ReturnType<UpdateDeps['check']>>;
  try {
    found = await deps.check();
  } catch {
    // No network, or GitHub is unreachable: the app works as it is, and asks again next start.
    return;
  }
  if (found === null) return;
  const update = found;
  let busy = false;
  const install = (): void => {
    if (busy) return;
    busy = true;
    view.working(`Downloading version ${update.version}…`);
    update
      .install()
      .then(() => {
        view.working('Restarting…');
        return deps.restart();
      })
      .catch((error: unknown) => {
        busy = false;
        view.failed(`The update did not install (${error instanceof Error ? error.message : String(error)}). Proxy Table keeps working as it is.`);
      });
  };
  view.offer(update.version, install, () => view.hide());
}

/** The shell's own updater and restart (the Tauri plugins), loaded only inside the desktop app. */
export async function shellUpdateDeps(): Promise<UpdateDeps> {
  const [{ check }, { relaunch }] = await Promise.all([import('@tauri-apps/plugin-updater'), import('@tauri-apps/plugin-process')]);
  return {
    async check() {
      const update = await check();
      return update ? { version: update.version, install: () => update.downloadAndInstall() } : null;
    },
    restart: relaunch,
  };
}

/** A bar in the corner of the window. */
export function updateBar(host: HTMLElement): UpdateView {
  const bar = document.createElement('div');
  bar.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:200;display:flex;align-items:center;gap:10px;max-width:460px;padding:10px 14px;border-radius:10px;' +
    'background:var(--pt-surface-2,#232a37);color:var(--pt-text,#e8ecf3);border:1px solid var(--pt-border,#333c4e);box-shadow:0 8px 24px rgba(0,0,0,.45);font:14px/1.35 system-ui,sans-serif';
  const text = document.createElement('span');
  const button = (label: string, onClick: () => void, primary: boolean): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = `cursor:pointer;padding:6px 12px;border-radius:8px;border:1px solid var(--pt-border,#333c4e);font:inherit;${primary ? 'background:var(--pt-accent,#e9a23b);color:#1b1305' : 'background:transparent;color:inherit'}`;
    b.addEventListener('click', onClick);
    return b;
  };
  const show = (line: string, ...buttons: HTMLButtonElement[]): void => {
    text.textContent = line;
    bar.replaceChildren(text, ...buttons);
    if (!bar.isConnected) host.append(bar);
  };
  const view: UpdateView = {
    offer: (version, onInstall, onLater) => show(`Proxy Table ${version} is out.`, button('Update and restart', onInstall, true), button('Later', onLater, false)),
    working: (line) => show(line),
    failed: (line) => show(line, button('Close', () => view.hide(), false)),
    hide: () => bar.remove(),
  };
  return view;
}
