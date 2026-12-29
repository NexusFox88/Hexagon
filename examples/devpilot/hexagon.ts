import { mobileTimeline, type MobilePage, type MobileStorage } from 'hexagon-agent-sdk/mobile';

type Backend = {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body: unknown): Promise<T>;
  server(): string;
};

const prefix = '/api/v1/mobile/project/hexagon';

/** Use the private DevPilot operator's existing authenticated transport. */
export function trackedTasks(api: Backend, storage: MobileStorage) {
  return {
    start(mode: 'react' | 'claude', jobId: string, input: unknown) {
      return api.post<{ run: string }>(prefix + '/' + mode + '/' + encodeURIComponent(jobId), input);
    },
    view(operator: string, run: string) {
      if (!operator) throw new Error('operator_required');
      const server = api.server();
      return mobileTimeline({
        run,
        scope: JSON.stringify(['devpilot', server, operator, 1]),
        storage,
        async load(after) {
          if (server !== api.server()) throw new Error('server_changed');
          const result = await api.get<MobilePage>(prefix + '/' + encodeURIComponent(run) + '/events?after=' + after);
          if (server !== api.server()) throw new Error('server_changed');
          return result;
        },
      });
    },
  };
}
