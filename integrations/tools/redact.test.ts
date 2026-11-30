import {expect,it} from 'vitest';
import {redactJsonCredentials} from './redact.js';

it('redacts JSON strings and keys without altering JSON primitives',()=>{
 expect(redactJsonCredentials({value:null,flag:true,count:123,nested:['null',{'null':'true'}]},['null','true','123']))
  .toEqual({value:null,flag:true,count:123,nested:['[REDACTED]',{'[REDACTED]':'[REDACTED]'}]});
});
it('preserves the original result and ignores empty credentials',()=>{
 const original={text:'private-key',nested:[false]};
 expect(redactJsonCredentials(original,['','private-key'])).toEqual({text:'[REDACTED]',nested:[false]});
 expect(original.text).toBe('private-key');
});
