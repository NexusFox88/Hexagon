import {t} from './i18n.js';
/** Shared optional behavior fields for direct Sessions and saved Agents. */
export function renderAgentBehavior(root,definition,onchange=()=>{},disabled=false){
 const group=document.createElement('details');
 group.open=Boolean(definition.identity||definition.instructions||definition.context||definition.output_schema);
 const summary=document.createElement('summary');summary.textContent=t('ui.behavior_title');group.append(summary);
 const help=document.createElement('p');help.className='hint';help.textContent=t('ui.behavior_help');group.append(help);
 for(const [key,value,save,max] of [
  ['ui.behavior_identity',definition.identity?.name??'',value=>{if(value)definition.identity={...definition.identity,name:value};else delete definition.identity;},200],
  ['ui.behavior_instructions',definition.instructions??'',value=>{if(value)definition.instructions=value;else delete definition.instructions;},32768],
  ['ui.behavior_context',definition.context?.text??'',value=>{if(value)definition.context={...definition.context,text:value};else if(definition.context?.documents?.length||definition.context?.files?.length)delete definition.context.text;else delete definition.context;},32768],
 ]){
  const label=document.createElement('label');label.textContent=t(key);
  const input=document.createElement(key==='ui.behavior_identity'?'input':'textarea');input.value=value;input.maxLength=max;input.disabled=disabled;input.setAttribute('aria-label',t(key));if(input.tagName==='TEXTAREA')input.rows=3;
  input.oninput=()=>{save(input.value);onchange();};label.append(input);group.append(label);
 }
 const schemaLabel=document.createElement('label');schemaLabel.textContent=t('ui.output_schema');
 const schema=document.createElement('textarea');schema.rows=5;schema.maxLength=16384;schema.spellcheck=false;schema.disabled=disabled;schema.setAttribute('aria-label',t('ui.output_schema'));schema.value=definition.output_schema?JSON.stringify(definition.output_schema,null,2):'';
 const hint=document.createElement('p');hint.className='hint';hint.textContent=t('ui.output_schema_help');
 const error=document.createElement('p');error.className='inline-error';error.setAttribute('role','status');
 schema.oninput=()=>{try{if(!schema.value.trim())delete definition.output_schema;else{const value=JSON.parse(schema.value);if(!value||Array.isArray(value)||typeof value!=='object')throw Error('invalid');definition.output_schema=value;}schema.setAttribute('aria-invalid','false');error.textContent='';}catch{definition.output_schema=null;schema.setAttribute('aria-invalid','true');error.textContent=t('ui.output_schema_invalid');}onchange();};
 schemaLabel.append(schema);group.append(schemaLabel,hint,error);
 root.append(group);
}
