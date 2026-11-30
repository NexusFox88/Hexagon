import {expect,it} from 'vitest';
import {autonomousVerdict,autonomousAttemptVerdict,completedAutonomousAttempt,qualifiedJourney} from './autonomous-verdict.js';
const complete=()=>({passed:true,status:'passed',autonomy:{passed:true,observer_mode:'process-offline-v1',control_plane_process_terminated:true,completed_before_observation:true},result_contract:{validated:true,initialization_preserved:true,repeatable_result:true,idempotent_submission:true,cursor_replay:true},auto_woke:true,file_verified:true,context_retained:true,cleanup:'closed'});
it('requires independent execution, recovery and confirmed cleanup together',()=>{
 expect(autonomousVerdict(complete())).toBe('passed');
 expect(autonomousVerdict({...complete(),autonomy:{...complete().autonomy,observer_traffic_detected:true}})).toBe('failed');
 for(const key of ['auto_woke','file_verified','context_retained'])expect(autonomousVerdict({...complete(),[key]:false})).toBe('failed');
 expect(autonomousVerdict({...complete(),cleanup:'closing'})).toBe('in_progress');
 expect(autonomousVerdict({...complete(),cleanup_error:'unknown_delete'})).toBe('failed');
 expect(autonomousVerdict({...complete(),autonomy:{...complete().autonomy,completed_before_observation:false}})).toBe('failed');
 expect(autonomousVerdict({...complete(),autonomy:{...complete().autonomy,observer_mode:'polling'}})).toBe('failed');
});

it('exports the latest attempt instead of an older successful journal',()=>{
 const old={...complete(),started_at:'2026-11-29T00:00:00Z'};
 const attempt={attempt_started_at:'2026-11-29T00:01:00Z',status:'running'};
 expect(autonomousAttemptVerdict(old,attempt)).toBe('in_progress');
 expect(autonomousAttemptVerdict(old,{...attempt,status:'failed',exit_code:1})).toBe('failed');
 expect(autonomousAttemptVerdict(old,{...attempt,status:'passed',exit_code:0})).toBe('failed');
 const fresh={...old,started_at:'2026-11-29T00:01:01Z'};
 expect(autonomousAttemptVerdict(fresh,{...attempt,status:'failed',exit_code:1})).toBe('failed');
 expect(autonomousAttemptVerdict(fresh,{...attempt,status:'passed',exit_code:0})).toBe('passed');
 expect(autonomousAttemptVerdict(old,{status:'unverified'})).toBe('passed');
 expect(autonomousAttemptVerdict(old,{status:'cleanup_required'})).toBe('failed');
});
it('does not turn a missing or partial observation into success',()=>{
 expect(autonomousVerdict(undefined)).toBe('unverified');
 expect(autonomousVerdict({session:'allocated'})).toBe('in_progress');
 expect(autonomousVerdict({...complete(),result_contract:{validated:true}})).toBe('failed');
});

it('rejects stale success when a new child fails before writing its report',()=>{
 const previous={...complete(),started_at:'2026-11-29T00:00:00Z'};
 const attempt='2026-11-29T00:01:00Z';
 expect(completedAutonomousAttempt(previous,attempt,1)).toBe(false);
 expect(completedAutonomousAttempt(previous,attempt,0)).toBe(false);
 const fresh={...previous,started_at:'2026-11-29T00:01:01Z'};
 expect(completedAutonomousAttempt(fresh,attempt,1)).toBe(false);
 expect(completedAutonomousAttempt(fresh,attempt,0)).toBe(true);
});

it('keeps a disqualified observation failed even if another SDK rewrites its shared journal',()=>{
 const raw={...complete(),session:'intervened'};
 expect(autonomousVerdict(qualifiedJourney(raw,{intervened:'acceptance_manual_recovery_intervention'}))).toBe('failed');
 expect(autonomousVerdict(qualifiedJourney({...raw,session:'fresh-independent-run'},{intervened:'acceptance_manual_recovery_intervention'}))).toBe('passed');
});
