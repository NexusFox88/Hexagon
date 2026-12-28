import {UiError} from './i18n.js';
/** Never enable a failed validation; retain the saved identity before any remote check. */
export async function verifySandboxConnection(api,saved,onSaved,failureKey='ui.sandbox_verify_failed'){
 onSaved(saved);
 const checked=await api('POST',`/connections/${saved.id}/validate`);onSaved(checked);
 if(checked.status!=='ready'){
  const code=checked.validation?.code;
  const known=['sandbox_openssh_unavailable','boxlite_engine_unavailable','boxlite_disk_space','boxlite_memory','boxlite_virtualization_unavailable','boxlite_platform_unsupported','boxlite_kvm_unavailable','boxlite_image_unavailable'];
  throw new UiError(known.includes(code)?`ui.${code}`:failureKey);
 }
 return api('PATCH',`/connections/${saved.id}`,{enabled:true});
}
