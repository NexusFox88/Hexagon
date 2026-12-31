import { project } from './replay.mjs';

// Run locally with a synthetic JSON fixture. A tool request alone never counts as a pass.
export default class ReceiptProvider {
  id() {
    return 'hexagon-receipts';
  }
  async callApi(prompt) {
    try {
      const { scope, events } = JSON.parse(prompt);
      const { order, unconfirmed } = project(scope, events);
      if (unconfirmed) return { error: 'One or more tool calls lack a receipt.' };
      return { output: JSON.stringify(order) };
    } catch {
      return { error: 'Invalid receipt stream.' };
    }
  }
}
