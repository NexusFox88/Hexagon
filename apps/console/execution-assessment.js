import {t,formatDate,formatList} from './i18n.js';
const node=(tag,text,css)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(css)e.className=css;return e;};
export function contractFacts(contract){
 return [
  ['ui.assessment_compatibility',contract.compatibility?.status==='supported'?'ui.assessment_supported':'ui.assessment_unsupported'],
  ['ui.assessment_evidence',contract.verification?.status==='observed'?'ui.assessment_observed':'ui.assessment_unverified'],
  ['ui.assessment_tools',contract.execution?.control_plane_required_for_tools?'ui.contract_online':'ui.contract_offline'],
 ];
}
export function renderExecutionAssessment(root,contract,{preflight=false}={}){
 const summary=node('div',undefined,'execution-assessment');
 if(preflight)summary.append(node('p',t('ui.assessment_configuration'),'hint'));
 const rows=node('dl',undefined,'initialization-properties');
 for(const [label,value]of contractFacts(contract))rows.append(node('dt',t(label)),node('dd',t(value)));
 summary.append(rows,node('p',t('ui.assessment_scope'),'hint'));
 for(const observation of contract.verification?.observations??[]){
  summary.append(node('p',t('ui.assessment_record',{date:formatDate(observation.checked_at),clients:formatList(observation.clients)}),'hint'));
 }
 const raw=node('details');raw.append(node('summary',t('ui.assessment_json')),node('pre',JSON.stringify(contract,null,2),'initialization-json'));
 summary.append(raw);root.append(summary);
}
