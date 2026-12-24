// The home screen's "Host a game": a button, and what the host has to do or pass on at each step.
import { h } from '../ui/dom.js';
import { probeServer } from '../net/findHost.js';
import { appHostShell, createHosting, HOST_PORT, type Hosting } from './hosting.js';

let hosting: Hosting | null = null;

/** The one hosting of this run of the app. */
export function theHosting(hosts: () => readonly string[]): Hosting {
  hosting ??= createHosting({
    shell: appHostShell(),
    probe: (url) => probeServer(url),
    hosts,
    newerVersion: async () => (await (await import('@tauri-apps/plugin-updater')).check())?.version ?? null,
  });
  return hosting;
}

/** This computer's own server, as an address the lobby can use, while it is being hosted here. */
export function ownServer(): string[] {
  return hosting?.state.step === 'on' ? [`127.0.0.1:${HOST_PORT}`] : [];
}

function link(text: string, url: string): HTMLElement {
  const a = h('a', { href: url }, text);
  a.addEventListener('click', (event) => {
    event.preventDefault();
    void import('@tauri-apps/plugin-opener').then((opener) => opener.openUrl(url)).catch(() => undefined);
  });
  return a;
}

/** A box showing text to copy by hand; it selects itself when clicked. */
function copyBox(text: string): HTMLElement {
  const box = h('input.ptl-host-address', { type: 'text', value: text, readOnly: true, 'aria-label': 'Your address' });
  box.addEventListener('focus', () => box.select());
  return box;
}

export function hostCard(hosts: () => readonly string[]): HTMLElement {
  const host = theHosting(hosts);
  const card = h('section.ptl-host');
  const button = (label: string, act: () => void, primary = false): HTMLElement => {
    const b = h(primary ? 'button.ptl-btn.primary' : 'button.ptl-btn', { type: 'button' }, label);
    b.addEventListener('click', act);
    return b;
  };
  const start = (): void => void host.start();
  const stop = (): void => void host.stop();
  const draw = (): void => {
    const s = host.state;
    if (s.step === 'off') {
      card.replaceChildren(h('p.ptl-head-note', null, 'Nobody hosting tonight? This computer can: the game server is part of the app. '), button('Host a game', start));
    } else if (s.step === 'starting') {
      card.replaceChildren(h('p.ptl-head-note', { role: 'status' }, s.note), button('Cancel', stop));
    } else if (s.step === 'needs-tailscale') {
      card.replaceChildren(
        h('p', null, h('strong', null, s.why === 'missing' ? 'Hosting needs Tailscale, which is not on this computer yet.' : 'Tailscale is installed but not connected.')),
        h(
          'ol.ptl-host-steps',
          null,
          h('li', null, 'Install Tailscale from ', link('tailscale.com/download', 'https://tailscale.com/download'), ' and sign in. A free personal account of your own is all it takes.'),
          h('li', null, 'Check that Tailscale says "Connected" (its icon is by the clock).'),
          h('li', null, 'Come back here and press the button again. The first time, Tailscale asks you to turn on "Funnel" for your account: say yes.'),
          h('li', null, 'Friends who only play need none of this.'),
        ),
        button('Try again', start, true),
        button('Not now', stop),
      );
    } else if (s.step === 'approve') {
      card.replaceChildren(
        h('p', null, h('strong', null, 'One step in your browser: '), 'Tailscale wants you to turn on Funnel, which is what lets friends reach this computer.'),
        h('p', null, link('Open the Tailscale page', s.url), ' and approve it. This screen carries on by itself; the first time it can take a few minutes.'),
        button('Cancel', stop),
      );
    } else if (s.step === 'on') {
      card.replaceChildren(
        h('p', { role: 'status' }, h('strong', null, 'You are hosting. '), 'Keep the app open: the server stops when it closes.'),
        copyBox(s.address),
        s.listed
          ? h('p.ptl-head-note', null, "This address is in the group's list of hosts, so everyone's app finds your rooms by itself.")
          : h(
              'ol.ptl-host-steps',
              null,
              h('li', null, "Send the address above to whoever keeps the group's card folder, to add as a line of hosts.txt. That is needed once."),
              h('li', null, 'Until it is listed, friends can enter it under "Use a different address" on this screen.'),
              h('li', null, 'The address is the same every time you host.'),
            ),
        button('Stop hosting', stop),
      );
    } else {
      card.replaceChildren(h('p.ptl-alert.warn', { role: 'alert' }, s.why), button('Try again', start, true), button('Close', stop));
    }
  };
  // The card is redrawn with the home screen; one that has left the page stops listening.
  const off = host.onChange(() => (card.isConnected === false && card.parentNode === null ? off() : draw()));
  draw();
  return card;
}
