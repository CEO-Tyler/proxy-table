// Turns a card database file into cards. The real parse (60 MB of XML, several seconds) runs in a
// module Web Worker so the page stays responsive; `createInlineParser` does the same work on the
// calling thread for tests and for browsers without Worker.
import type { Card } from '@proxytable/shared';
import { parseCardDatabaseChunked } from './chunkedParse.js';

/** Parses card database files. `path` only labels the file for messages. */
export interface FileParser {
  parse(file: File, path: string, onProgress?: (fraction: number) => void): Promise<Card[]>;
  /** Releases the worker. Safe to call twice. */
  close(): void;
}

/** What the page sends to the worker. */
export interface WorkerRequest {
  id: number;
  file: Blob;
}

/** What the worker sends back: progress while parsing, then the cards or an error. */
export type WorkerResponse =
  | { id: number; kind: 'progress'; fraction: number }
  | { id: number; kind: 'done'; cards: Card[] }
  | { id: number; kind: 'error'; message: string };

export function createInlineParser(): FileParser {
  return {
    async parse(file, _path, onProgress) {
      const xml = await file.text();
      return parseCardDatabaseChunked(xml, onProgress ? { onProgress } : {});
    },
    close() {},
  };
}

interface PendingParse {
  resolve(cards: Card[]): void;
  reject(error: Error): void;
  onProgress: ((fraction: number) => void) | undefined;
}

/** A parser backed by one module worker (created on first use, so no worker for fully cached loads). */
export function createWorkerParser(): FileParser {
  let worker: Worker | undefined;
  let nextId = 1;
  const pending = new Map<number, PendingParse>();

  const failAll = (message: string): void => {
    for (const entry of pending.values()) entry.reject(new Error(message));
    pending.clear();
  };

  const start = (): Worker => {
    // The literal `new Worker(new URL(..., import.meta.url), ...)` form is what Vite bundles.
    const created = new Worker(new URL('./indexWorker.ts', import.meta.url), { type: 'module' });
    created.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      const entry = pending.get(message.id);
      if (!entry) return;
      if (message.kind === 'progress') {
        entry.onProgress?.(message.fraction);
        return;
      }
      pending.delete(message.id);
      if (message.kind === 'done') entry.resolve(message.cards);
      else entry.reject(new Error(message.message));
    };
    created.onerror = (event) => {
      created.terminate();
      if (worker === created) worker = undefined;
      failAll(event.message || 'The card parser stopped unexpectedly.');
    };
    return created;
  };

  return {
    parse(file, path, onProgress) {
      return new Promise<Card[]>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject, onProgress });
        try {
          worker ??= start();
          const request: WorkerRequest = { id, file };
          worker.postMessage(request);
        } catch (error) {
          pending.delete(id);
          reject(new Error(`Could not parse ${path}: ${error instanceof Error ? error.message : String(error)}`));
        }
      });
    },
    close() {
      worker?.terminate();
      worker = undefined;
      failAll('The card parser was closed.');
    },
  };
}

/** The worker-backed parser where Workers exist, otherwise the inline one. */
export function createDefaultParser(): FileParser {
  return typeof Worker === 'undefined' ? createInlineParser() : createWorkerParser();
}
