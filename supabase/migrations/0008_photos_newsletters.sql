-- Batch two (docs/plans/002-photos-and-generating.md): photos, which units a
-- photo belongs to (and its Image N slot there), and the generated
-- newsletters. Every table gets RLS here, in the same file that creates it.
--
-- Who may do what (docs/SPEC.md role matrix):
--   read photos, unit photos, newsletters    admin, client relations, viewer (NOT designer)
--   upload photos, set slots, generate       admin, client relations

-- ── helpers ────────────────────────────────────────────────────────────────

-- Admin or client relations: may upload photos, set slots and generate.
create or replace function public.can_work_cycle()
returns boolean
language sql security definer stable
set search_path = public
as $$
  select coalesce(public.current_app_role() in ('admin', 'client_relations'), false)
$$;

-- The photo size/quality for whoever may upload photos (app_settings itself
-- stays admin-only).
create or replace function public.photo_upload_settings()
returns table (max_edge integer, quality numeric, keep_originals boolean)
language plpgsql security definer stable
set search_path = public
as $$
begin
  if not public.can_work_cycle() then
    raise exception 'Only admin and client relations can upload photos.' using errcode = '42501';
  end if;
  return query
    select s.photo_max_edge, s.photo_quality, s.photo_keep_originals from public.app_settings s;
end
$$;
revoke execute on function public.photo_upload_settings() from public, anon;
grant execute on function public.photo_upload_settings() to authenticated;

-- A unit and a photo must be of the same cycle (composite foreign keys below).
alter table public.cycle_units add constraint cycle_units_id_cycle_key unique (id, cycle_id);

-- ── photos ─────────────────────────────────────────────────────────────────

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.cycles (id),
  storage_path text not null unique check (char_length(storage_path) between 1 and 400),
  -- where it came from on the photographer's disk, e.g. "NB-064A-B/IMG_0012.jpg"
  source_path text not null check (char_length(source_path) between 1 and 600),
  file_name text not null check (char_length(file_name) between 1 and 255),
  -- the same file chosen again is skipped (name + size + date modified)
  source_key text not null check (char_length(source_key) between 1 and 700),
  file_size bigint not null check (file_size >= 0),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  -- camera date (EXIF), else the file's date
  taken_at timestamptz,
  uploaded_by uuid references public.profiles (id),
  uploaded_at timestamptz not null default now(),
  unique (cycle_id, source_key),
  unique (id, cycle_id)
);

create index photos_cycle_idx on public.photos (cycle_id);

alter table public.photos enable row level security;

create policy photos_select on public.photos
  for select using (public.can_read_cycle_data());
create policy photos_insert on public.photos
  for insert with check (public.can_work_cycle() and uploaded_by = auth.uid());
create policy photos_delete on public.photos
  for delete using (public.can_work_cycle());

-- Which units a photo belongs to (several for a shared photo like NB-064A-B)
-- and which frame it fills there (Image 1, Image 2, …; null = not used).
create table public.unit_photos (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null,
  photo_id uuid not null,
  cycle_unit_id uuid not null,
  slot integer check (slot is null or slot between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (photo_id, cycle_id) references public.photos (id, cycle_id) on delete cascade,
  foreign key (cycle_unit_id, cycle_id) references public.cycle_units (id, cycle_id),
  unique (photo_id, cycle_unit_id)
);

-- One photo per frame per unit.
create unique index unit_photos_one_per_slot on public.unit_photos (cycle_unit_id, slot)
  where slot is not null;
create index unit_photos_unit_idx on public.unit_photos (cycle_unit_id);

create trigger unit_photos_updated_at
  before update on public.unit_photos
  for each row execute function public.set_updated_at();

alter table public.unit_photos enable row level security;

create policy unit_photos_select on public.unit_photos
  for select using (public.can_read_cycle_data());
create policy unit_photos_insert on public.unit_photos
  for insert with check (public.can_work_cycle());
create policy unit_photos_update on public.unit_photos
  for update using (public.can_work_cycle()) with check (public.can_work_cycle());
create policy unit_photos_delete on public.unit_photos
  for delete using (public.can_work_cycle());

-- ── newsletters ────────────────────────────────────────────────────────────

-- Batch three adds converted / approved / sent.
create type public.newsletter_stage as enum ('generated');

-- One per cycle unit. "Waiting for photos" and "Ready" are worked out, not
-- stored; `fingerprint` (the unit's values, photos and template version when
-- it was made) tells when a newsletter is out of date.
create table public.newsletters (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null,
  cycle_unit_id uuid not null,
  template_version_id uuid not null references public.template_versions (id),
  storage_path text not null check (char_length(storage_path) between 1 and 400),
  file_name text not null check (char_length(file_name) between 1 and 255),
  stage public.newsletter_stage not null default 'generated',
  fingerprint text not null default '',
  -- template fields that came out empty / frames left with the template's picture
  empty_fields text[] not null default '{}',
  frames_without_photo integer[] not null default '{}',
  generated_by uuid references public.profiles (id),
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (cycle_unit_id, cycle_id) references public.cycle_units (id, cycle_id),
  unique (cycle_unit_id)
);

create index newsletters_cycle_idx on public.newsletters (cycle_id);

create trigger newsletters_updated_at
  before update on public.newsletters
  for each row execute function public.set_updated_at();

alter table public.newsletters enable row level security;

create policy newsletters_select on public.newsletters
  for select using (public.can_read_cycle_data());
create policy newsletters_insert on public.newsletters
  for insert with check (public.can_work_cycle() and generated_by = auth.uid());
create policy newsletters_update on public.newsletters
  for update using (public.can_work_cycle())
  with check (public.can_work_cycle() and generated_by = auth.uid());

-- ── files ──────────────────────────────────────────────────────────────────
-- Private buckets; files are read through short-lived signed links or the
-- signed-in browser client. Uploads come straight from the browser.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('photos', 'photos', false, 52428800, array['image/jpeg', 'image/png', 'image/webp']),
  ('newsletters', 'newsletters', false, 104857600,
   array['application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do nothing;

create policy photos_objects_select on storage.objects
  for select using (bucket_id in ('photos', 'newsletters') and public.can_read_cycle_data());
create policy photos_objects_insert on storage.objects
  for insert with check (bucket_id in ('photos', 'newsletters') and public.can_work_cycle());
create policy photos_objects_delete on storage.objects
  for delete using (bucket_id in ('photos', 'newsletters') and public.can_work_cycle());
