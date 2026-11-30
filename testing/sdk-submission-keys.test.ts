import {it,expect,vi} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {Hexagon} from '../sdk/typescript/index.js';
it('TypeScript rejects missing or invalid submission keys before any HTTP request',async()=>{
 const client=new Hexagon('http://127.0.0.1:1','fixture');const request=vi.spyOn(client,'request');
 for(const key of [undefined,null,'','   ',42,'a'.repeat(257)])await expect(client.submit('session','Execute once',key as any)).rejects.toMatchObject({code:'invalid_idempotency_key'});
 expect(request).not.toHaveBeenCalled();
});
it('Python rejects missing or invalid submission keys before any HTTP request',()=>{
 const source=`from hexagon import Hexagon
c=Hexagon('http://127.0.0.1:1','fixture')
def forbidden(*args,**kwargs):
    raise AssertionError('HTTP request must not occur')
c.request=forbidden
for key in [None,'','   ',42,'a'*257]:
    try:
        c.submit('session','Execute once',key)
    except ValueError as error:
        assert str(error)=='invalid_idempotency_key'
    else:
        raise AssertionError('Invalid key accepted')
print('passed')
`;
 expect(execFileSync('python3',['-c',source],{env:{...process.env,PYTHONPATH:resolve('sdk/python')},encoding:'utf8'}).trim()).toBe('passed');
});
