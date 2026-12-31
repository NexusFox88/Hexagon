-- A terminal result can be assigned to only one consumer in its tenant.
CREATE UNIQUE INDEX external_operation_child ON external_operations(tenant_id,operation_id)
  WHERE left(operation_id,6)='inbox_';
