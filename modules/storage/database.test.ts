import { expect, it, vi } from 'vitest';
import { openDatabase } from './database.js';

it('handles lost idle clients without disclosing server diagnostics or rerunning a query', async () => {
  const pool = openDatabase('postgres://127.0.0.1:1/unused');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const failure = new Error('private-provider-detail');
    expect(() => pool.emit('error', failure, {})).not.toThrow();
    expect(warn.mock.calls).toEqual([['database_idle_connection_lost']]);
    expect(pool.totalCount).toBe(0);
  } finally {
    warn.mockRestore();
    await pool.end();
  }
});
