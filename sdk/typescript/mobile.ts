/** Browser / React Native entry. Only an authenticated application backend may read Hexagon. */
export type MobileEvent = { id: string; type: string; summary?: string };
export type MobilePage = { run: string; events: MobileEvent[] };
export interface MobileStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): unknown;
  removeItem(key: string): unknown;
}
export type MobileOptions = {
  /** Stable server + tenant + signed-in user + projection version. */
  scope: string;
  run: string;
  storage: MobileStorage;
  load: (after: string, signal?: AbortSignal) => Promise<MobilePage>;
};
const end = new Set(['run.completed', 'run.failed', 'run.cancelled']);
function row(event: MobileEvent): MobileEvent {
  if (
    !event ||
    typeof event.id !== 'string' ||
    !/^[1-9]\d*$/.test(event.id) ||
    !Number.isSafeInteger(Number(event.id)) ||
    typeof event.type !== 'string' ||
    !event.type ||
    event.type.length > 96 ||
    event.type === 'stream.end' ||
    (event.summary !== undefined && (typeof event.summary !== 'string' || event.summary.length > 1024))
  )
    throw new Error('invalid_view_event');
  return {
    id: event.id,
    type: event.type,
    ...(event.summary === undefined ? {} : { summary: event.summary }),
  };
}

/** Serialize resume calls and persist the visible window with its cursor in one write.
 * Render the returned snapshot by replacement. Poll on foreground / next notification.
 */
export function mobileTimeline({ scope, run, storage, load }: MobileOptions) {
  if (!scope || !run) throw new Error('missing_view_identity');
  const key = 'hexagon:view:1:' + JSON.stringify([scope, run]);
  let queued = Promise.resolve();
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const result = queued.then(fn);
    queued = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  return {
    clear: () =>
      serial(async () => {
        await storage.removeItem(key);
      }),
    resume: (signal?: AbortSignal) =>
      serial(async () => {
        const stop = () => {
          if (signal?.aborted) throw new Error('observation_stopped');
        };
        stop();
        const saved = await storage.getItem(key);
        const prior: MobileEvent[] = saved === null ? [] : JSON.parse(saved);
        if (!Array.isArray(prior) || prior.length > 128) throw new Error('invalid_saved_view');
        const events = prior.map(row);
        for (let i = 1; i < events.length; i++) {
          const prev = events[i - 1]!;
          if (end.has(prev.type) || Number(events[i]!.id) !== Number(prev.id) + 1)
            throw new Error('invalid_saved_view');
        }
        const after = events[events.length - 1]?.id ?? '0';
        // Reauthorize through the app before revealing even a cached terminal view.
        stop();
        const page = await load(after, signal);
        stop();
        if (page.run !== run || !Array.isArray(page.events) || page.events.length > 500)
          throw new Error('invalid_view_page');
        let changed = false;
        for (const input of page.events) {
          const next = row(input);
          const last = events[events.length - 1];
          if (Number(next.id) <= Number(last?.id ?? 0)) {
            const original = events.find((e) => e.id === next.id);
            if (!original || original.type !== next.type || original.summary !== next.summary)
              throw new Error('conflicting_event');
            continue;
          }
          if (Number(next.id) !== Number(last?.id ?? 0) + 1 || end.has(last?.type ?? ''))
            throw new Error('timeline_gap');
          events.push(next);
          changed = true;
        }
        const visible = events.slice(-128);
        const last = visible[visible.length - 1];
        if (changed) await storage.setItem(key, JSON.stringify(visible));
        stop();
        return {
          events: visible,
          after: last?.id ?? '0',
          terminal: end.has(last?.type ?? ''),
          changed,
          more: page.events.length === 500 && changed,
        };
      }),
  };
}
