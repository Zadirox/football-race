/** A dialog-scoped cache of unparsed, immutable local GLB bytes.
 * At most one speculative download, two retained files, 1 MiB per file.
 * Geometries/textures are never cached here or shared between stages.
 */
const MAX_FILES = 2;
const MAX_FILE_BYTES = 1024 * 1024;
type Request = {
  controller: AbortController;
  consumers: number;
  warm: boolean;
  promise: Promise<ArrayBuffer>;
};
type FetchModel = typeof fetch;

function abortError() {
  return new DOMException('Preview no longer selected', 'AbortError');
}

export function createTacticalModelCache(fetchModel: FetchModel = fetch) {
  const ready = new Map<string, ArrayBuffer>();
  const inflight = new Map<string, Request>();
  let warming: string | undefined;
  let generation = 0;
  let intentTimer: ReturnType<typeof setTimeout> | undefined;

  function retain(url: string, data: ArrayBuffer) {
    if (data.byteLength > MAX_FILE_BYTES) return;
    ready.delete(url);
    ready.set(url, data);
    if (ready.size > MAX_FILES) ready.delete(ready.keys().next().value!);
  }
  function lookup(url: string) {
    const data = ready.get(url);
    if (data) retain(url, data);
    return data;
  }
  function start(url: string, warm: boolean) {
    const controller = new AbortController();
    const version = generation;
    const promise = (async () => {
      const response = await fetchModel(url, { signal: controller.signal });
      if (!response.ok) throw new Error('Model ' + response.status);
      const data = await response.arrayBuffer();
      if (controller.signal.aborted) throw abortError();
      if (version === generation) retain(url, data);
      return data;
    })().finally(() => {
      if (inflight.get(url)?.controller === controller) {
        inflight.delete(url);
        if (warming === url) warming = undefined;
      }
    });
    const request = { controller, consumers: 0, warm, promise };
    inflight.set(url, request);
    return request;
  }
  function release(url: string, request: Request) {
    if (request.consumers || request.warm) return;
    if (inflight.get(url) === request) inflight.delete(url);
    if (warming === url) warming = undefined;
    request.controller.abort();
  }
  function cancelIntent() {
    clearTimeout(intentTimer);
    const url = warming;
    warming = undefined;
    const request = url ? inflight.get(url) : undefined;
    if (request && url) {
      request.warm = false;
      release(url, request);
    }
  }

  return {
    /** Short dwell, so simply crossing a row never starts four speculative parses. */
    intent(url: string) {
      if (warming === url) return;
      cancelIntent();
      if (lookup(url)) return;
      intentTimer = setTimeout(() => {
        if (lookup(url)) return;
        warming = url;
        const request = inflight.get(url) ?? start(url, true);
        request.warm = true;
        void request.promise.catch(() => {});
      }, 120);
    },
    cancelIntent,
    read(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
      if (signal.aborted) return Promise.reject(abortError());
      const cached = lookup(url);
      if (cached) return Promise.resolve(cached);
      const request = inflight.get(url) ?? start(url, false);
      request.consumers++;
      return new Promise((resolve, reject) => {
        const done = () => {
          signal.removeEventListener('abort', stopped);
          --request.consumers;
          release(url, request);
        };
        function stopped() {
          done();
          reject(abortError());
        }
        signal.addEventListener('abort', stopped, { once: true });
        request.promise.then(
          bytes => { if (!signal.aborted) { done(); resolve(bytes); } },
          error => { if (!signal.aborted) { done(); reject(error); } },
        );
      });
    },
    invalidate(url: string) {
      ready.delete(url);
    },
    clear() {
      generation++;
      cancelIntent();
      for (const request of inflight.values()) request.controller.abort();
      inflight.clear();
      ready.clear();
    },
  };
}

export const tacticalModelUrl = (item: import('@/lib/game/tactical-inventory').TacticalItem) => `/assets/items/3d/${item}.glb`;
