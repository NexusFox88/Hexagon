import {t} from './i18n.js';
export function renderToolExecution(root,connection){
 root.replaceChildren();root.hidden=connection.kind!=='tool';if(root.hidden)return;
 const policy=connection.execution??{location:'sandbox',credential_mode:'provider_native'};
 for(const [id,key,options] of [['tool-location','tool_execution_location',['sandbox','control_plane']],['tool-credential-mode','tool_credential_delivery',['provider_native','sandbox']]]){
  const label=document.createElement('label'),select=document.createElement('hx-select');label.htmlFor=id;label.textContent=t(`ui.${key}`);select.id=id;select.setAttribute('aria-label',label.textContent);
  select.setOptions(options.map(value=>({value,label:t(id!=='tool-location'&&value==='sandbox'?'ui.tool_credential_mode_sandbox':`ui.${id==='tool-location'?'tool_location':'credential_mode'}_${value}`)})));select.value=id==='tool-location'?policy.location:policy.credential_mode;root.append(label,select);
 }
 const help=document.createElement('p');help.className='hint';root.append(help);
 const paint=()=>{const local=root.querySelector('#tool-location').value==='sandbox';root.querySelector('#tool-credential-mode').hidden=!local;root.querySelector('label[for="tool-credential-mode"]').hidden=!local;help.textContent=t(local?'ui.tool_sandbox_boundary':'ui.tool_control_plane_boundary');};
 root.querySelector('#tool-location').onchange=paint;paint();
}
export function toolExecutionValue(){return {location:document.getElementById('tool-location').value,credential_mode:document.getElementById('tool-credential-mode').value};}
