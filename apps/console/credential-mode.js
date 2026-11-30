import {t} from './i18n.js';
/** Explicit delivery consent. No provider-dependent silent fallback. */
export function renderCredentialMode(root,draft,changed){
 const label=document.createElement('label'),input=document.createElement('hx-select'),help=document.createElement('p');
 input.id='credential-mode';label.htmlFor=input.id;label.textContent=t('ui.credential_mode');input.setAttribute('aria-label',label.textContent);
 input.setOptions(['provider_native','sandbox'].map(value=>({value,label:t(`ui.credential_mode_${value}`)})));
 input.value=draft.credential_mode??'provider_native';help.className='hint';
 const paint=()=>help.textContent=t(input.value==='sandbox'?'ui.credential_guest_warning':'ui.credential_native_help');
 input.onchange=()=>{draft.credential_mode=input.value;paint();changed();};paint();root.append(label,input,help);
}
