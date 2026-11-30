import {afterEach,expect,it,vi} from 'vitest';
import {Sandbox} from 'e2b';
import {E2BConnector} from './e2b.js';
afterEach(()=>vi.restoreAllMocks());
it('converges an uncertain E2B pause only after inspecting the same running resource',async()=>{
 const connector=new E2BConnector({},'fixture');
 const inspect=vi.spyOn(connector,'inspect');
 const pause=vi.spyOn(Sandbox,'pause').mockResolvedValue(true);
 inspect.mockResolvedValue({id:'original',state:'paused',expires_at:'',memory_mb:4096});
 await connector.reconcilePause('original');expect(pause).not.toHaveBeenCalled();
 inspect.mockRejectedValueOnce(Error('unreachable'));
 await expect(connector.reconcilePause('original')).rejects.toThrow('unreachable');expect(pause).not.toHaveBeenCalled();
 inspect.mockResolvedValue(null);await connector.reconcilePause('original');expect(pause).not.toHaveBeenCalled();
 inspect.mockResolvedValue({id:'original',state:'running',expires_at:'',memory_mb:4096});
 await connector.reconcilePause('original');expect(pause).toHaveBeenCalledTimes(1);expect(pause.mock.calls[0]?.[0]).toBe('original');
});
