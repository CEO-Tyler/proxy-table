// Every server message, for add-ons that care about more than the game view.
import type { ClientMsg, ServerMsg } from '@proxytable/shared';

export type ServerListener = (message: ServerMsg, send: (m: ClientMsg) => boolean) => void;

const listeners = new Set<ServerListener>();

export function onServerMessage(listener: ServerListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function emitServerMessage(message: ServerMsg, send: (m: ClientMsg) => boolean): void {
  for (const listener of [...listeners]) listener(message, send);
}
