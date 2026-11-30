import { expect, it } from 'vitest';
import { failureDiagnostic } from './failure.js';
it('retains status and known transport codes while excluding arbitrary provider data', () => {
  expect(failureDiagnostic(Object.assign(new Error('credential-in-message'), {status:429, code:'credential-in-code', body:'private', url:'private'}))).toEqual({category:'Error', status:429});
  expect(failureDiagnostic(Object.assign(new TypeError('private'), {cause:{code:'ECONNRESET'}}))).toEqual({category:'TypeError', code:'ECONNRESET'});
  expect(failureDiagnostic({name:'credential-in-name',status:'private',code:'private'})).toEqual({category:'provider_error'});
});

it('exposes only enumerated internal failure messages, never arbitrary provider text',()=>{
 expect(failureDiagnostic(new Error('sprites_background_start_unknown'))).toEqual({category:'Error',code:'sprites_background_start_unknown'});
 expect(failureDiagnostic(new Error('runtime_request_failed_409'))).toEqual({category:'Error',code:'runtime_request_failed_409'});
 expect(failureDiagnostic(new Error('runtime_request_failed_409 secret'))).toEqual({category:'Error'});
 expect(failureDiagnostic(new Error('sprites_private_secret_value'))).toEqual({category:'Error'});
 expect(failureDiagnostic(new Error('harness_node_selection_failed'))).toEqual({category:'Error',code:'harness_node_selection_failed'});
 expect(failureDiagnostic(new Error('harness_install_failed private'))).toEqual({category:'Error'});
 expect(failureDiagnostic({name:'FilesystemError',message:'private path',path:'/private',code:'private'})).toEqual({category:'FilesystemError'});
 expect(failureDiagnostic(new Error('Command timed out after 20000 ms'))).toEqual({category:'TimeoutError',code:'sandbox_command_timeout'});
 expect(failureDiagnostic(new Error('Command timed out after 20000 ms private'))).toEqual({category:'Error'});
});
