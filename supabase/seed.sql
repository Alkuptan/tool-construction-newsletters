-- LOCAL DEV SEED — runs only on `pnpm db:reset` against the LOCAL database.
-- (For a linked cloud dev project, use `pnpm seed-dev` instead — it goes
-- through the admin API.)
--
-- Dev logins (local only — never create these on a production project):
--   admin@dev.local     / devpassword123   (Admin — Planning)
--   designer@dev.local  / devpassword123   (Designer)
--   relations@dev.local / devpassword123   (Client relations)
--   member@dev.local    / devpassword123   (Viewer — the `member` role)
-- The negative-permission check in the verification loop signs in as each
-- and confirms they CANNOT do what the role matrix in docs/SPEC.md forbids.
-- The template files themselves are loaded by `pnpm load-templates` (files
-- cannot be put in storage from SQL).

-- Creating auth users directly in SQL is a local-dev-only pattern; the
-- handle_new_user trigger creates the matching profiles rows.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token,
  email_change, email_change_token_new
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000001',
    'authenticated', 'authenticated', 'admin@dev.local',
    extensions.crypt('devpassword123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Dev Admin"}',
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000002',
    'authenticated', 'authenticated', 'member@dev.local',
    extensions.crypt('devpassword123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Dev Viewer"}',
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000003',
    'authenticated', 'authenticated', 'designer@dev.local',
    extensions.crypt('devpassword123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Dev Designer"}',
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000004',
    'authenticated', 'authenticated', 'relations@dev.local',
    extensions.crypt('devpassword123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Dev Relations"}',
    now(), now(), '', '', '', ''
  );

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
values
  (
    gen_random_uuid(), '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    '{"sub":"00000000-0000-0000-0000-000000000001","email":"admin@dev.local","email_verified":true}',
    'email', now(), now(), now()
  ),
  (
    gen_random_uuid(), '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000002',
    '{"sub":"00000000-0000-0000-0000-000000000002","email":"member@dev.local","email_verified":true}',
    'email', now(), now(), now()
  ),
  (
    gen_random_uuid(), '00000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000003',
    '{"sub":"00000000-0000-0000-0000-000000000003","email":"designer@dev.local","email_verified":true}',
    'email', now(), now(), now()
  ),
  (
    gen_random_uuid(), '00000000-0000-0000-0000-000000000004',
    '00000000-0000-0000-0000-000000000004',
    '{"sub":"00000000-0000-0000-0000-000000000004","email":"relations@dev.local","email_verified":true}',
    'email', now(), now(), now()
  );

-- Promote the dev admin. handle_new_user() deliberately creates every profile
-- as 'member' (it never trusts client-supplied roles); admins are always set
-- explicitly by a trusted path — here the seed, in prod the create-admin
-- script / invite action.
update public.profiles set role = 'admin' where email = 'admin@dev.local';
update public.profiles set role = 'designer' where email = 'designer@dev.local';
update public.profiles set role = 'client_relations' where email = 'relations@dev.local';
