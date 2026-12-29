ALTER TABLE runner_actions
  ADD COLUMN operation text NOT NULL DEFAULT 'check'
    CHECK (operation IN ('check','repair','commit','push','undo')),
  ADD COLUMN parent_action text,
  ADD COLUMN delivery boolean NOT NULL DEFAULT false,
  ADD COLUMN attempt integer NOT NULL DEFAULT 0 CHECK (attempt BETWEEN 0 AND 2),
  ADD COLUMN review jsonb,
  ADD COLUMN deadline timestamptz,
  ADD CONSTRAINT runner_parent_fk FOREIGN KEY (tenant_id,run_id,parent_action)
    REFERENCES runner_actions(tenant_id,run_id,action_id);
CREATE UNIQUE INDEX runner_one_successor ON runner_actions(tenant_id,run_id,parent_action)
  WHERE parent_action IS NOT NULL;
CREATE INDEX runner_by_device ON runner_actions(tenant_id,runner_id,created_at DESC);
