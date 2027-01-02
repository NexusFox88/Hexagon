import { Worker } from 'node:worker_threads';
import { project } from './agent.js';

type Label = { type: string };
type Sink = (event: Label) => unknown;

/** Best effort only. Use an async sink or the file worker for blocking IO. */
export class Observer {
  private queue: Label[] = [];
  private closed = false;
  private counts = { delivered: 0, dropped: 0, failed: 0 };
  private waiters = new Set<() => void>();
  private cleanup?: () => void;
  private draining = false;
  constructor(
    private sink: Sink,
    private capacity = 256,
  ) {
    if (typeof sink !== 'function' || !Number.isSafeInteger(capacity) || capacity < 1)
      throw Error('invalid_observer');
  }
  static sqlite(path: string, executor: string, jobId: string, scope = 'default', capacity = 256) {
    if (path === ':memory:') throw Error('observer_requires_file');
    let worker: Worker | undefined;
    let active: ((ok: boolean) => void) | undefined;
    const obs = new Observer(
      (event) =>
        new Promise<void>((resolve, reject) => {
          if (!worker) {
            const current = new Worker(new URL('./observer-worker.js', import.meta.url), {
              workerData: { path, executor, jobId, scope },
              execArgv: [],
            });
            worker = current;
            const stop = () => {
              if (worker === current) {
                worker = undefined;
                active?.(false);
              }
            };
            current.on('error', stop);
            current.on('exit', stop);
            current.on('message', (ok: boolean) => {
              if (worker === current) active?.(ok);
            });
            current.unref();
          }
          active = (ok: boolean) => {
            active = undefined;
            if (ok) resolve();
            else reject(Error('observer_write_failed'));
          };
          worker.postMessage(event);
        }),
      capacity,
    );
    obs.cleanup = () => {
      worker?.postMessage(null);
    };
    return obs;
  }
  get stats() {
    return { ...this.counts, pending: this.queue.length };
  }
  record = (event: unknown) => {
    if (this.closed || this.queue.length >= this.capacity) {
      this.counts.dropped++;
      return false;
    }
    try {
      const item = project(event);
      if (!item) {
        this.counts.dropped++;
        return false;
      }
      this.queue.push({ type: item.type.slice(6) });
      if (!this.draining) {
        this.draining = true;
        setImmediate(() => void this.drain());
      }
      return true;
    } catch {
      this.counts.dropped++;
      return false;
    }
  };
  private async drain() {
    while (this.queue.length) {
      try {
        await this.sink(this.queue[0]!);
        this.counts.delivered++;
      } catch {
        this.counts.failed++;
      }
      this.queue.shift();
    }
    this.draining = false;
    if (this.closed) this.cleanup?.();
    for (const wake of this.waiters) wake();
  }
  async flush(timeoutMs = 1000) {
    if (!this.draining) return true;
    return new Promise<boolean>((resolve) => {
      const wake = () => {
        clearTimeout(timer);
        this.waiters.delete(wake);
        resolve(true);
      };
      const timer = setTimeout(() => {
        this.waiters.delete(wake);
        resolve(false);
      }, timeoutMs);
      this.waiters.add(wake);
    });
  }
  close(timeoutMs = 1000) {
    if (!this.closed && !this.draining) this.cleanup?.();
    this.closed = true;
    return this.flush(timeoutMs);
  }
  async *tap<T>(events: AsyncIterable<T> | Iterable<T>) {
    for await (const event of events) {
      this.record(event);
      yield event;
    }
  }
  langchain() {
    return {
      name: 'hexagon',
      handleToolStart: () => {
        this.record({ type: 'tool_call' });
      },
      handleToolEnd: () => {
        this.record({ type: 'tool_result' });
      },
      handleToolError: () => {
        this.record({ type: 'error' });
      },
    };
  }
}
