-- Batch three (docs/plans/003-convert-approve-send.md): converted PDF/JPEG,
-- approval, Outlook drafts, sent; unit owners (clients); email wording.
-- Every new table gets RLS here, in the same file that creates it.
--
-- Who may do what (docs/SPEC.md role matrix):
--   upload converted files, approve, drafts, mark sent   admin, client relations
--   re-open a Sent newsletter                            admin
--   read clients                                         admin, client relations, viewer (NOT designer)
--   write clients                                        admin, client relations

-- ── newsletter journey ─────────────────────────────────────────────────────

alter type public.newsletter_stage add value if not exists 'converted';
alter type public.newsletter_stage add value if not exists 'approved';
alter type public.newsletter_stage add value if not exists 'draft_made';
alter type public.newsletter_stage add value if not exists 'sent';

alter table public.newsletters
  add column pdf_path text check (pdf_path is null or char_length(pdf_path) between 1 and 400),
  add column jpg_path text check (jpg_path is null or char_length(jpg_path) between 1 and 400),
  add column converted_by uuid references public.profiles (id),
  add column converted_at timestamptz,
  add column approved_by uuid references public.profiles (id),
  add column approved_at timestamptz,
  add column draft_by uuid references public.profiles (id),
  add column draft_at timestamptz,
  add column sent_by uuid references public.profiles (id),
  add column sent_at timestamptz;

-- Approving, sending etc. are done by other people than the one who
-- generated, so the update check no longer pins generated_by; the trigger
-- below fills every "who" from the signed-in person instead.
alter policy newsletters_update on public.newsletters
  using (public.can_work_cycle())
  with check (public.can_work_cycle());

create or replace function public.newsletters_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Only an admin moves a Sent newsletter (re-open). The service role
  -- (auth.uid() is null) is the trusted back door for scripts.
  if old.stage = 'sent' and auth.uid() is not null and not public.is_admin()
     and (new.stage is distinct from old.stage or new.storage_path is distinct from old.storage_path) then
    raise exception 'Only an admin can re-open a sent newsletter.' using errcode = '42501';
  end if;
  if auth.uid() is not null then
    new.generated_by := case when new.generated_at is distinct from old.generated_at then auth.uid() else old.generated_by end;
    new.converted_by := case when new.converted_at is distinct from old.converted_at then auth.uid() else old.converted_by end;
    new.approved_by := case when new.approved_at is distinct from old.approved_at then auth.uid() else old.approved_by end;
    new.draft_by := case when new.draft_at is distinct from old.draft_at then auth.uid() else old.draft_by end;
    new.sent_by := case when new.sent_at is distinct from old.sent_at then auth.uid() else old.sent_by end;
  end if;
  return new;
end
$$;

create trigger newsletters_guard
  before update on public.newsletters
  for each row execute function public.newsletters_guard();

-- The converter's PDF and JPEG live next to the PPTX.
update storage.buckets
  set allowed_mime_types = array[
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/pdf',
    'image/jpeg'
  ]
  where id = 'newsletters';

-- ── clients (unit owners) ──────────────────────────────────────────────────
-- Kept across cycles: linked to the unit CODE, not to a cycle unit.

create type public.client_role as enum ('to', 'cc');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  unit_code text not null check (char_length(btrim(unit_code)) between 1 and 80),
  -- unit code with no spaces, dots, underscores or dashes, upper case (as
  -- unitKeyLoose in src/lib/merge/text.ts) — how a cycle unit finds its clients
  unit_key text not null check (char_length(unit_key) between 1 and 80),
  name text not null default '' check (char_length(name) <= 200),
  -- stored in lower case, so one address is one client per unit
  email text not null check (
    email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' and char_length(email) <= 254 and email = lower(email)
  ),
  role public.client_role not null default 'to',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.clients add constraint clients_unit_email unique (unit_key, email);
create index clients_unit_idx on public.clients (unit_key);

create trigger clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

alter table public.clients enable row level security;

create policy clients_select on public.clients
  for select using (public.can_read_cycle_data());
create policy clients_insert on public.clients
  for insert with check (public.can_work_cycle() and created_by = auth.uid());
create policy clients_update on public.clients
  for update using (public.can_work_cycle()) with check (public.can_work_cycle());
create policy clients_delete on public.clients
  for delete using (public.can_work_cycle());

-- ── email wording (admin sets it; client relations use it) ────────────────

alter table public.app_settings
  add column email_subject text not null
    default 'Construction update — {Unit} — {Period}'
    check (char_length(email_subject) between 1 and 300),
  add column email_body text not null
    default E'Dear {Name},\n\nPlease find below the construction update for your unit {Unit} in {Project} for {Period}. The newsletter is also attached as a PDF.\n\n{newsletter}\n\nKind regards,'
    check (char_length(email_body) between 1 and 5000);

create or replace function public.email_settings()
returns table (subject text, body text, cc_emails text[])
language plpgsql security definer stable
set search_path = public
as $$
begin
  if not public.can_work_cycle() then
    raise exception 'Only admin and client relations make Outlook drafts.' using errcode = '42501';
  end if;
  return query select s.email_subject, s.email_body, s.cc_emails from public.app_settings s;
end
$$;
revoke execute on function public.email_settings() from public, anon;
grant execute on function public.email_settings() to authenticated;
