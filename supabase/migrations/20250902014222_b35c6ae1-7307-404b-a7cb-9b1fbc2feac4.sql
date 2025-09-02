-- Disable email confirmations in auth.config
UPDATE auth.config SET enable_confirmations = false WHERE TRUE;