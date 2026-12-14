-- The four kinds of people (docs/SPEC.md "Users & roles"):
--   admin            Planning — everything
--   designer         uploads PowerPoint templates; sees templates and the project list only
--   client_relations photos, generating, approving, sending
--   member           shown as "Viewer": reads everything, writes nothing
-- `member` stays the default every new sign-up gets (DECISIONS 0009).
--
-- New enum values cannot be used in the transaction that adds them, so the
-- helpers and tables that use them are in the next migration.
alter type public.app_role add value if not exists 'designer';
alter type public.app_role add value if not exists 'client_relations';
