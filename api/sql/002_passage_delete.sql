-- Lets whoever created a passage link delete it. Only a hash of their key is stored.
-- Passages shared before this have no hash, so no key can delete them.
ALTER TABLE shared_passages ADD COLUMN IF NOT EXISTS delete_hash CHAR(64);
