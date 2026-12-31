-- Scope every intent and receipt to the same tenant and parent timeline.
CREATE TABLE external_operations (
  tenant_id text NOT NULL,
  run_id uuid NOT NULL,
  operation_id text NOT NULL,
  intent_ref text NOT NULL,
  generation uuid NOT NULL,
  version bigint NOT NULL,
  state text NOT NULL CHECK(state IN ('waiting','approved','denied','active','applied','not_applied')),
  expires_at timestamptz,
  stop_id uuid,
  receipt_id uuid,
  PRIMARY KEY (tenant_id,run_id,operation_id),
  UNIQUE (tenant_id,receipt_id),
  FOREIGN KEY (tenant_id,run_id) REFERENCES external_runs(tenant_id,id) ON DELETE CASCADE,
  CHECK ((state IN ('applied','not_applied')) = (receipt_id IS NOT NULL AND stop_id IS NOT NULL))
);
CREATE INDEX external_operation_pending ON external_operations(tenant_id,run_id,version)
  WHERE state IN ('waiting','approved','active');
