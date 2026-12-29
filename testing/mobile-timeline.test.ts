import { describe, it, expect } from 'vitest';
import { mobileTimeline, type MobileEvent, type MobileOptions } from '../sdk/typescript/mobile.js';

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  };
}
const first = { id: '1', type: 'run.started' };
const last = { id: '2', type: 'run.completed' };
function viewer(load: MobileOptions['load'], storage: MobileOptions['storage'] = memory(), scope = 'a') {
  return mobileTimeline({ scope, run: 'r', storage, load });
}
describe('mobile timeline', () => {
  it('serializes refresh, resumes from saved rows and reauthorizes even at completion', async () => {
    const seen: string[] = [];
    const store = memory();
    const v = viewer(async (after) => {
      seen.push(after);
      return { run: 'r', events: after === '0' ? [first] : [first, last] };
    }, store);
    const [a, b] = await Promise.all([v.resume(), v.resume()]);
    expect([a.terminal, b.terminal]).toEqual([false, true]);
    expect((await v.resume()).changed).toBe(false);
    expect(seen).toEqual(['0', '1', '2']);
    await expect(
      viewer(async () => {
        throw Error('denied');
      }, store).resume(),
    ).rejects.toThrow('denied');
    expect(
      (
        await viewer(
          async (after) => {
            expect(after).toBe('0');
            return { run: 'r', events: [] };
          },
          store,
          'b',
        ).resume()
      ).events,
    ).toEqual([]);
    await v.clear();
    expect((await v.resume()).after).toBe('1');
  });
  it('does not advance after storage failure, interruption or foreign data', async () => {
    const store = memory();
    await expect(
      viewer(async () => ({ run: 'r', events: [first] }), {
        ...store,
        setItem: async () => {
          throw Error('full');
        },
      }).resume(),
    ).rejects.toThrow('full');
    const controller = new AbortController();
    await expect(
      viewer(async () => {
        controller.abort();
        return { run: 'r', events: [first] };
      }, store).resume(controller.signal),
    ).rejects.toThrow('stopped');
    await expect(viewer(async () => ({ run: 'other', events: [first] }), store).resume()).rejects.toThrow(
      'invalid_view_page',
    );
    const ok = viewer(async (after) => {
      expect(after).toBe('0');
      return { run: 'r', events: [{ ...first, data: { raw: 'secret' } }] };
    }, store);
    expect((await ok.resume()).events).toEqual([first]);
  });
  it('rejects gaps, conflicting duplicates and events after cancellation', async () => {
    for (const events of [
      [last],
      [first, { ...first, type: 'different' }],
      [first, { ...last, type: 'run.cancelled' }, { id: '3', type: 'run.completed' }],
    ]) {
      await expect(viewer(async () => ({ run: 'r', events })).resume()).rejects.toThrow();
    }
  });
  it('keeps a bounded display window with one cursor', async () => {
    const events: MobileEvent[] = Array.from({ length: 500 }, (_, i) => ({
      id: String(i + 1),
      type: 'agent.progress',
    }));
    const view = viewer(async (after) => ({
      run: 'r',
      events: after === '0' ? events : [{ ...last, id: '501', type: 'run.failed' }],
    }));
    const firstPage = await view.resume();
    expect(firstPage.more).toBe(true);
    expect(firstPage.events).toHaveLength(128);
    expect((await view.resume()).terminal).toBe(true);
  });
});
