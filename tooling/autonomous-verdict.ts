/** A successful command alone is not evidence for the complete cloud journey. */
export function autonomousVerdict(journey:any):'unverified'|'in_progress'|'passed'|'failed' {
 if(!journey)return 'unverified';
 if(journey.error||journey.cleanup_error||journey.status==='failed'||journey.autonomy?.observer_traffic_detected)return 'failed';
 const contract=journey.result_contract;
 if(journey.passed&&journey.autonomy?.passed&&journey.autonomy?.observer_mode==='process-offline-v1'&&
  journey.autonomy.control_plane_process_terminated&&journey.autonomy.completed_before_observation&&
  contract?.validated&&contract.initialization_preserved&&contract.repeatable_result&&contract.idempotent_submission&&contract.cursor_replay&&
  journey.auto_woke&&journey.file_verified&&journey.context_retained&&journey.cleanup==='closed')return 'passed';
 return journey.cleanup==='closed'?'failed':'in_progress';
}

export function completedAutonomousAttempt(journey:any,startedAt:string,exitCode:unknown):boolean {
 return exitCode===0&&Number.isFinite(Date.parse(startedAt))&&
  Date.parse(journey?.started_at)>=Date.parse(startedAt)&&autonomousVerdict(journey)==='passed';
}

/** The newest attempt takes precedence over a retained successful journal. */
export function autonomousAttemptVerdict(journey:any,attempt:any):ReturnType<typeof autonomousVerdict> {
 if(attempt?.status==='cleanup_required')return 'failed';
 if(!attempt?.attempt_started_at)return autonomousVerdict(journey);
 if(attempt.status==='running')return 'in_progress';
 if(attempt.status==='failed'||attempt.status==='cleanup_required'||attempt.exit_code!==0)return 'failed';
 return completedAutonomousAttempt(journey,attempt.attempt_started_at,attempt.exit_code)?'passed':'failed';
}

/** Explicit disqualifications survive concurrent journal updates and stale archives. */
export function qualifiedJourney(journey:any,disqualified:Record<string,string>){
 const reason=journey?.session&&disqualified[journey.session];
 return reason?{...journey,status:'failed',passed:false,error:reason}:journey;
}
