// Module worker: parses one card database file off the main thread. Loaded by `createWorkerParser`.
import { parseCardDatabaseChunked } from './chunkedParse.js';
import type { WorkerRequest, WorkerResponse } from './workerParser.js';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse): void;
};

scope.onmessage = async (event) => {
  const { id, file } = event.data;
  try {
    const xml = await file.text();
    const cards = parseCardDatabaseChunked(xml, {
      onProgress: (fraction) => scope.postMessage({ id, kind: 'progress', fraction }),
    });
    scope.postMessage({ id, kind: 'done', cards });
  } catch (error) {
    scope.postMessage({ id, kind: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
