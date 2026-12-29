import pg from 'pg';

export function openDatabase(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 10000 });
  // pg has already removed the failed idle client. Active queries still reject.
  // An unhandled pool error would otherwise terminate every active run.
  pool.on('error', () => {
    console.warn('database_idle_connection_lost');
  });
  return pool;
}
export async function transaction<T>(pool: pg.Pool, work: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}
