import {Ajv} from 'ajv';
import {z} from 'zod';

// A bounded, offline JSON Schema subset. Remote references and mutation are forbidden.
function schemaValidator(schema:Record<string,unknown>) {
  const encoded=JSON.stringify(schema);
  if(Buffer.byteLength(encoded)>16384)throw Error('schema_too_large');
  let nodes=0;
  const visit=(value:unknown,depth:number)=>{
    if(depth>20||++nodes>2000)throw Error('schema_too_complex');
    if(value&&typeof value==='object')for(const [key,child]of Object.entries(value)){
      visit(child,depth+1);
    }
  };
  visit(schema,0);
  const inspect=(value:unknown)=>{
    if(!value||typeof value!=='object'||Array.isArray(value))return;
    const node=value as Record<string,unknown>;
    if(['$async','$ref','$dynamicRef','$recursiveRef','pattern','patternProperties','format'].some(key=>Object.hasOwn(node,key)))throw Error('unsupported_schema_keyword');
    for(const key of ['properties','$defs','definitions','dependencies','dependentSchemas'])if(node[key]&&typeof node[key]==='object')Object.values(node[key] as object).forEach(inspect);
    for(const key of ['items','additionalItems','additionalProperties','contains','not','propertyNames','if','then','else']){const child=node[key];if(Array.isArray(child))child.forEach(inspect);else inspect(child);}
    for(const key of ['allOf','anyOf','oneOf'])if(Array.isArray(node[key]))(node[key] as unknown[]).forEach(inspect);
  };
  inspect(schema);
  return new Ajv({strict:true,allErrors:false,validateFormats:false,addUsedSchema:false}).compile(schema);
}
export const outputSchemaInput=z.record(z.unknown()).superRefine((schema,ctx)=>{
  try{schemaValidator(schema);}catch{ctx.addIssue({code:z.ZodIssueCode.custom,message:'Invalid or unsupported output schema'});}
});
export interface ResultValidation {
  status:'not_requested'|'valid'|'invalid';
  code?:'output_not_json'|'output_schema_mismatch';
  source?:'whole_response'|'json_suffix'|'json_fence';
}
/** Never retry model calls or external side effects to repair output. Preserve original text. */
export function executionResult(text:string,artifacts:unknown[],schema?:Record<string,unknown>) {
  const base={schema_version:1 as const,role:'assistant' as const,text,artifacts,usage:null};
  if(!schema)return {...base,validation:{status:'not_requested'} as ResultValidation};
  let structured:unknown,source:NonNullable<ResultValidation['source']>='whole_response';
  try{structured=JSON.parse(text);}catch{
    // Only a complete final JSON block is eligible. No model call, task replay,
    // coercion or edits to original text. Callers can require whole_response.
    const fence=text.match(/(?:^|\n)```(?:json)?[ \t]*\n([\s\S]*?)\n```\s*$/i);
    const candidates=fence?[{value:fence[1]!,source:'json_fence' as const}]:[...text.matchAll(/^[ \t]*[\{\[]/gm)].slice(-32).map(match=>({value:text.slice(match.index),source:'json_suffix' as const}));
    const parsed:Array<{value:unknown;source:NonNullable<ResultValidation['source']>}>=[];
    for(const candidate of candidates){try{parsed.push({value:JSON.parse(candidate.value),source:candidate.source});}catch{}}
    if(parsed.length!==1)return {...base,validation:{status:'invalid',code:'output_not_json'} as ResultValidation};
    structured=parsed[0]!.value;source=parsed[0]!.source;
  }
  const valid=schemaValidator(schema)(structured);
  return {...base,structured,validation:{status:valid?'valid':'invalid',source,...(!valid?{code:'output_schema_mismatch' as const}:{})} as ResultValidation};
}
