-- External producers own execution. These rows never enter the managed worker queue.
CREATE TABLE external_runs (
  tenant_id text NOT NULL REFERENCES tenants(id),
  id uuid NOT NULL,
  executor text NOT NULL,
  external_id text NOT NULL,
  workspace_ref text,
  state text NOT NULL CHECK (state IN ('running','cancelling','completed','failed','cancelled')),
  last_sequence bigint NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, executor, external_id)
);
CREATE INDEX external_runs_history ON external_runs(tenant_id, created_at DESC, id DESC);
CREATE INDEX external_workspace_history ON external_runs(tenant_id, workspace_ref, created_at DESC, id DESC);

CREATE TABLE external_run_events (
  tenant_id text NOT NULL,
  run_id uuid NOT NULL,
  sequence bigint NOT NULL CHECK (sequence > 0),
  source_id text,
  type text NOT NULL,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id, run_id, sequence),
  UNIQUE (tenant_id, run_id, source_id),
  FOREIGN KEY (tenant_id, run_id) REFERENCES external_runs(tenant_id,id) ON DELETE CASCADE
);
