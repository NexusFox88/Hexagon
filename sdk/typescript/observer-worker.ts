import { parentPort, workerData } from 'node:worker_threads';
import { Embedded } from './embedded.js';

if (parentPort) {
  const port = parentPort;
  const db = new Embedded(workerData.path, workerData.scope);
  const job = db.track(workerData.executor, workerData.jobId);
  port.on('message', (event) => {
    if (event === null) {
      db.close();
      port.close();
      return;
    }
    try {
      job.record(event);
      port.postMessage(true);
    } catch {
      port.postMessage(false);
    }
  });
}
