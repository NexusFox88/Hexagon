import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { dirname, isAbsolute } from 'node:path';

// A dedicated private directory per operator. No arbitrary prompts, tokens or tool output.
export function history(path) {
  if (!isAbsolute(path) || statSync(dirname(path)).mode & 0o077)
    throw new Error('Use a private history directory');
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, scope TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS turns(seq INTEGER PRIMARY KEY, session TEXT, verb TEXT, answer TEXT);`);
  const scope = (cwd, assignment) =>
    createHash('sha256')
      .update(JSON.stringify([cwd, assignment.job.id, assignment.id, assignment.intent]))
      .digest('hex');
  return {
    create(cwd, assignment) {
      const id = randomUUID();
      db.prepare('INSERT INTO sessions VALUES(?,?)').run(id, scope(cwd, assignment));
      return id;
    },
    verify(id, cwd, assignment) {
      if (!db.prepare('SELECT 1 FROM sessions WHERE id=? AND scope=?').get(id, scope(cwd, assignment)))
        throw new Error('Session is unavailable');
    },
    turns(id) {
      return db.prepare('SELECT verb,answer FROM turns WHERE session=? ORDER BY seq').iterate(id);
    },
    begin(id, verb) {
      return db.prepare('INSERT INTO turns(session,verb) VALUES(?,?)').run(id, verb).lastInsertRowid;
    },
    complete(seq, text) {
      db.prepare('UPDATE turns SET answer=? WHERE seq=?').run(text, seq);
    },
    close() {
      db.close();
    },
  };
}
