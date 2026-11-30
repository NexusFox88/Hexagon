-- Existing connections retain their control-plane credential boundary.
ALTER TABLE connections ADD COLUMN execution jsonb NOT NULL DEFAULT '{"location":"control_plane","credential_mode":"provider_native"}'::jsonb;
