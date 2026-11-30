import {canonicalJson} from './canonical-json.js';
import {evidenceFor} from './verification.js';
import {createHash} from 'node:crypto';
import type { HarnessDefinition } from './harness.js';

export interface CombinationInput {
  harness: HarnessDefinition;
  sandboxCapabilities: readonly string[];
  modelProvider: string;
  toolCapabilities: readonly (readonly string[])[];
  requiredCapabilities: readonly string[];
  initialization: boolean;
  network: { mode: string; allowed_hosts: string[] };
  credentialHost: string;
  toolExecution?: readonly ('sandbox'|'control_plane')[];
  credentialMode?: 'provider_native'|'sandbox';
  scope?: {configuration_digest?:string;sandbox_provider:string;model:string;tools:Array<{provider:string;version:number}>};
}

/** Structural compatibility is not evidence of a successful provider allocation or cloud test. */
export function resolveCombination(input: CombinationInput) {
  const { harness, sandboxCapabilities: sandbox, toolCapabilities: tools } = input;
  const reasons: string[] = [];
  if (!harness.model_providers.includes(input.modelProvider)) reasons.push('incompatible_model');
  if (tools.length && !harness.capabilities.includes('tools')) reasons.push('harness_tools_unsupported');
  if (harness.image && !sandbox.includes('oci_image')) reasons.push('sandbox_oci_image_unsupported');
  if (harness.image?.registry_secret_id && !sandbox.includes('private_oci_image')) reasons.push('sandbox_private_image_unsupported');
  if (input.initialization && !harness.capabilities.includes('initialization')) reasons.push('harness_initialization_unsupported');
  // Ownership is explicit: an arbitrary adapter cannot grant another layer's capability.
  const capabilities = new Set([
    ...sandbox.filter(capability => !['tools', 'initialization', 'conversation', 'approval'].includes(capability)),
    ...harness.capabilities.filter(capability => ['tools', 'initialization', 'conversation'].includes(capability)),
  ]);
  if (harness.capabilities.includes('tools') && tools.length && tools.every(value => value.includes('approval'))) capabilities.add('approval');
  if (input.requiredCapabilities.some(capability => !capabilities.has(capability))) reasons.push('missing_capability');
  if (input.network.mode === 'allowlist') {
    if (!sandbox.includes('network_allowlist')) reasons.push('network_policy_unsupported');
    if (!input.network.allowed_hosts.includes(input.credentialHost)) reasons.push('model_host_not_allowed_by_network_policy');
  }
  const contract={
    version:'autonomous-results-v2',
    control_plane_required_for_tools:input.toolExecution?.some(location=>location==='control_plane')??(tools.length>0),
    model_execution:'sandbox',
    credential_isolation:input.credentialMode==='provider_native'&&sandbox.includes('native_credential_auth')?'provider_native':input.credentialMode==='sandbox'?'guest_readable':'unverified',
    pause:{supported:sandbox.includes('pause_resume'),task_boundary_only:true,in_flight_resume:false,
      preservation:sandbox.includes('filesystem_resume')?'filesystem':sandbox.includes('pause_resume')?'memory':'unverified',
      conversation:harness.capabilities.includes('conversation')?'adapter_declared':'unsupported'},
    result_delivery:{mode:'control_plane_pull',offline_retention:'bounded_by_provider_resource',after_import:'control_plane_storage'},
    capability_owners:Object.fromEntries([...capabilities].sort().map(capability=>[capability,['tools','initialization','conversation'].includes(capability)?'harness':capability==='approval'?'control_plane':'sandbox_provider'])),
  };
  const fingerprint=createHash('sha256').update(canonicalJson({contract,harness,scope:input.scope??null,modelProvider:input.modelProvider,network:input.network,tools})).digest('hex');
  return {
    execution:contract,
    fingerprint,
    schema_version: 1 as const,
    requirements: {
      sandbox_capabilities: [...sandbox],
      tool_capabilities: tools.map(value => [...value]),
    },
    compatibility: { status: reasons.length ? 'unsupported' as const : 'supported' as const, reasons },
    capabilities: [...capabilities].sort(),
    // Historical matrix entries must not certify newly changed contracts.
    verification: evidenceFor(fingerprint),
  };
}
