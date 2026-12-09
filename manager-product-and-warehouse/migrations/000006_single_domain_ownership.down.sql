-- Reconstructing retired customer replicas/financial records is unsafe.
-- Restore a pre-upgrade backup and the previous application version together.
DO $$ BEGIN RAISE EXCEPTION 'Irreversible ownership retirement: restore pre-upgrade database backup'; END $$;
