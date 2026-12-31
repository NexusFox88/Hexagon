import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerOpenClaw } from './adapter.mjs';
export default {
  id: 'hexagon-check-tools',
  name: 'Hexagon checks',
  register(api) {
    const file = process.env.HEXAGON_CHECK_BINDING;
    if (!file || !isAbsolute(file)) return;
    registerOpenClaw(api, async () => (await import(pathToFileURL(file).href)).default());
  },
};
