import {describe,it,expect} from 'vitest';
import {executionResult,outputSchemaInput} from './result-contract.js';
import {compileInitialization,initializationInput} from './initialization.js';
import {sessionInput} from './sessions.js';
const schema={type:'object',properties:{answer:{type:'string'}},required:['answer'],additionalProperties:false};
describe('result contract without execution replay',()=>{
 it('preserves text and artifacts with explicit unknown usage',()=>{
  expect(executionResult('answer',[{id:'file'}])).toMatchObject({text:'answer',artifacts:[{id:'file'}],usage:null,validation:{status:'not_requested'}});
 });
 it('validates JSON without coercing or removing properties',()=>{
  expect(executionResult('{"answer":"ok"}',[],schema)).toMatchObject({structured:{answer:'ok'},validation:{status:'valid'}});
  const text='{"answer":3}';expect(executionResult(text,[],schema)).toMatchObject({text,structured:{answer:3},validation:{status:'invalid',code:'output_schema_mismatch'}});
  expect(executionResult('done',[],schema)).toMatchObject({text:'done',validation:{status:'invalid',code:'output_not_json'}});
 });
 it('rejects external references, regex and malformed schemas before execution',()=>{
  for(const invalid of [{$async:true,type:'object'},{$ref:'https://example.com/schema'},{type:'invalid'},{type:'string',pattern:'(a+)+$'},{type:'object',dependencies:{answer:{properties:{answer:{type:'string',pattern:'(a+)+$'}}}}}])expect(outputSchemaInput.safeParse(invalid).success).toBe(false);
 });
 it('extracts only a complete final JSON block and reports its source without changing text',()=>{
  for(const [text,source] of [['Work completed.\n{"answer":"ok"}','json_suffix'],['```json\n{"answer":"ok"}\n```','json_fence']]){
   expect(executionResult(text!,[],schema)).toMatchObject({text,structured:{answer:'ok'},validation:{status:'valid',source}});
  }
  expect(executionResult('{"answer":"ok"}\nUnstructured ending',[],schema).validation.status).toBe('invalid');
 });
 it('accepts data fields named like schema keywords',()=>{
  expect(outputSchemaInput.safeParse({type:'object',properties:{pattern:{type:'string'},format:{type:'string'}}}).success).toBe(true);
 });
 it('delivers shared guidance and includes the schema in initialization identity',()=>{
  const init=compileInitialization({output_schema:schema})!;
  expect(init.system).toContain('single JSON value');
  expect(initializationInput('Continue','native',init)).toContain('ONLY one JSON value');
  expect(init.digest).not.toBe(compileInitialization({output_schema:{type:'string'}})?.digest);
 });
 it('rejects silently ignored schema overrides on saved Agents',()=>{
  expect(sessionInput.safeParse({agent_id:'00000000-0000-4000-8000-000000000001',sandbox_connection_id:'00000000-0000-4000-8000-000000000002',model_connection_id:'00000000-0000-4000-8000-000000000003',output_schema:schema}).success).toBe(false);
 });
});
