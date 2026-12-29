CREATE TABLE runner_invitations (
  digest text PRIMARY KEY,
  tenant_id text NOT NULL REFERENCES tenants(id),
  workspace_ref text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE connected_runners (
  tenant_id text NOT NULL REFERENCES tenants(id),
  id uuid NOT NULL,
  token_digest text NOT NULL UNIQUE,
  workspace_ref text NOT NULL,
  platform text NOT NULL,
  tasks jsonb NOT NULL,
  last_seen timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  revoked_at timestamptz,
  PRIMARY KEY (tenant_id,id)
);

CREATE TABLE runner_actions (
  tenant_id text NOT NULL,
  run_id uuid NOT NULL,
  action_id text NOT NULL,
  runner_id uuid NOT NULL,
  task text NOT NULL,
  profile text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('fixed','git')),
  state text NOT NULL CHECK (state IN
    ('queued','leased','review','running','uncertain','succeeded','failed','cancelled','rejected','abandoned')),
  proposal jsonb,
  approval text,
  lease_id uuid,
  lease_until timestamptz,
  receipt jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant_id,run_id,action_id),
  FOREIGN KEY (tenant_id,run_id) REFERENCES external_runs(tenant_id,id),
  FOREIGN KEY (tenant_id,runner_id) REFERENCES connected_runners(tenant_id,id)
);
-- One unclosed operation fences each device and each run, even after a restart.
CREATE UNIQUE INDEX runner_device_fence ON runner_actions(tenant_id,runner_id)
  WHERE state IN ('queued','leased','review','running','uncertain');
CREATE UNIQUE INDEX runner_run_fence ON runner_actions(tenant_id,run_id)
  WHERE state IN ('queued','leased','review','running','uncertain');
CREATE INDEX runner_run_history ON runner_actions(tenant_id,run_id,created_at);
