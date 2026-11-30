import { afterEach, expect, it, vi } from 'vitest';
import { ExecError, SpriteCommand, SpritesClient } from '@fly/sprites';
import { SpritesConnector } from './sprites.js';

vi.mock('node:crypto',async importOriginal=>({...await importOriginal<typeof import('node:crypto')>(),randomUUID:()=> 'test-command'}));
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();});
it('waits for a cold-wake acknowledgement without replaying the command',async()=>{
 vi.useFakeTimers();
 const start=vi.spyOn(SpriteCommand.prototype,'start').mockImplementation(async function(this:SpriteCommand){
  setTimeout(()=>this.stdout.emit('data',Buffer.from('hexagon-started-test-command\n')),20000);
 });
 const close=vi.spyOn(SpriteCommand.prototype,'close').mockImplementation(()=>{});
 const pending=new SpritesConnector({},'fixture').execute('sandbox','true',{background:true});
 await vi.advanceTimersByTimeAsync(20000);
 expect(await pending).toEqual({stdout:'',stderr:'',exit_code:null});
 expect(start).toHaveBeenCalledTimes(1);
 expect(close).toHaveBeenCalledTimes(1);
});
it('returns observed nonzero exits so Harness installation can probe for a missing executable', async()=>{
  const execFile=vi.fn().mockRejectedValue(new ExecError('command failed',{stdout:'',stderr:'not found',exitCode:127}));
  vi.spyOn(SpritesClient.prototype,'sprite').mockReturnValue({execFile} as any);
  expect(await new SpritesConnector({},'fixture').execute('sandbox','missing --version')).toEqual({stdout:'',stderr:'not found',exit_code:127});
});
it('keeps a transport failure distinct from an observed command exit', async()=>{
  const failure=new TypeError('connection lost');
  vi.spyOn(SpritesClient.prototype,'sprite').mockReturnValue({execFile:vi.fn().mockRejectedValue(failure)} as any);
  await expect(new SpritesConnector({},'fixture').execute('sandbox','anything')).rejects.toBe(failure);
});
it('binds provider activity to a bounded guest Run guard without account credentials',async()=>{
 const connector=new SpritesConnector({},'private-provider-key');
 const execute=vi.spyOn(connector,'execute').mockResolvedValue({stdout:'',stderr:'',exit_code:null});
 await connector.keepAwakeForRun('sandbox','run-one',900);
 expect(execute).toHaveBeenCalledWith('sandbox',expect.stringContaining('/runs/run-one/state.json 900 --pulse'),{background:true,timeout_seconds:900});
 expect(execute.mock.calls[0]![1]).not.toContain('private-provider-key');
 await expect(connector.keepAwakeForRun('sandbox','../escape',900)).rejects.toThrow('invalid_run_keepalive');
});
