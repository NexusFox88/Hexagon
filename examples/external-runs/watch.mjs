// Run this on a trusted backend with a private directory for each workspace.
import { Hexagon, openSQLiteTimeline } from '../../sdk/typescript/dist/index.js';
import { resolve } from 'node:path';

const [run, directory] = process.argv.slice(2);
if (!run || !directory) throw new Error('Usage: node watch.mjs RUN_ID PRIVATE_DIRECTORY');
const client = await Hexagon.local();
const view = await openSQLiteTimeline(resolve(directory, 'timeline.db'));
try {
  for await (const event of client.followExternalRun(run, view)) {
    console.log(event.id, event.type, JSON.stringify(event.data));
  }
} finally {
  view.close();
}
