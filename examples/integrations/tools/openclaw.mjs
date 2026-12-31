import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerOpenClaw } from './checks.mjs';
export default {
  id: 'hexagon-check-tools',
  name: 'Hexagon checks',
  register(api) {
    const file = process.env.HEXAGON_CHECK_BINDING;
    if (!file || !isAbsolute(file)) return;
    const binding = pathToFileURL(file).href;
    registerOpenClaw(api, async () => (await import(binding)).default(undefined, binding));
  },
};
