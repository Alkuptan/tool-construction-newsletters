-- Batch one (docs/plans/001-foundation.md): projects, templates with
-- versions, cycles, the Excel import, cycle units, project figures, settings,
-- and the private "templates" file bucket. Every table gets RLS here, in the
-- same file that creates it.
--
-- Who may do what (docs/SPEC.md role matrix):
--   read projects / templates            everyone signed in (designers included)
--   write projects, cycles, imports      admin
--   write templates and their versions   admin, designer
--   read cycles, units, project figures  admin, client relations, viewer (NOT designer)
--   settings                             admin

-- ── helpers ────────────────────────────────────────────────────────────────

-- The roles that may see a cycle's data. Designers see templates only.
create or replace function public.can_read_cycle_data()
returns boolean
language sql security definer stable
set search_path = public
as $$
  select coalesce(public.current_app_role() in ('admin', 'client_relations', 'member'), false)
$$;

-- Admin or designer: may upload templates and set the active version.
create or replace function public.can_write_templates()
returns boolean
language sql security definer stable
set search_path = public
as $$
  select coalesce(public.current_app_role() in ('admin', 'designer'), false)
$$;

-- How names are compared everywhere (Excel project names, aliases, photo
-- folders): lower case, only letters, digits and %. Same as `nameKey` in
-- src/lib/merge/text.ts — keep the two in step.
create or replace function public.name_key(value text)
returns text
language sql immutable
set search_path = public
as $$
  select regexp_replace(lower(coalesce(value, '')), '[^a-z0-9%]', '', 'g')
$$;

-- ── templates ──────────────────────────────────────────────────────────────

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- The one template used by projects that have none of their own.
  is_default boolean not null default false,
  active_version_id uuid,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index templates_name_key on public.templates (public.name_key(name));
create unique index templates_one_default on public.templates ((true)) where is_default;

create trigger templates_updated_at
  before update on public.templates
  for each row execute function public.set_updated_at();

alter table public.templates enable row level security;

create policy templates_select on public.templates
  for select using (auth.uid() is not null);
create policy templates_insert on public.templates
  for insert with check (public.can_write_templates() and created_by = auth.uid());
create policy templates_update on public.templates
  for update using (public.can_write_templates()) with check (public.can_write_templates());

-- Each upload is a new version, stored exactly as uploaded. Versions are never
-- changed or deleted: there are no update/delete policies on purpose.
create table public.template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.templates (id),
  version_no integer not null check (version_no >= 1),
  storage_path text not null check (char_length(storage_path) between 1 and 400),
  file_name text not null check (char_length(file_name) between 1 and 255),
  file_size bigint not null check (file_size >= 0),
  -- The check report: fields found, photo frames, unknown fields, problems.
  report jsonb not null default '{}'::jsonb,
  uploaded_by uuid references public.profiles (id),
  uploaded_at timestamptz not null default now(),
  unique (template_id, version_no),
  unique (id, template_id)
);

create index template_versions_template_idx on public.template_versions (template_id);

alter table public.template_versions enable row level security;

create policy template_versions_select on public.template_versions
  for select using (auth.uid() is not null);
create policy template_versions_insert on public.template_versions
  for insert with check (public.can_write_templates() and uploaded_by = auth.uid());

-- The active version must be one of the template's own versions.
alter table public.templates
  add constraint templates_active_version_fkey
  foreign key (active_version_id, id) references public.template_versions (id, template_id);

-- ── projects ───────────────────────────────────────────────────────────────

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- e.g. ^K6- sends K6 units to Kamaran K6 (a regular expression, case-insensitive)
  unit_pattern text check (unit_pattern is null or char_length(unit_pattern) <= 200),
  -- none → the default template is used
  template_id uuid references public.templates (id),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index projects_name_key on public.projects (public.name_key(name));
create index projects_template_idx on public.projects (template_id);

create trigger projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

alter table public.projects enable row level security;

create policy projects_select on public.projects
  for select using (auth.uid() is not null);
create policy projects_insert on public.projects
  for insert with check (public.is_admin());
create policy projects_update on public.projects
  for update using (public.is_admin()) with check (public.is_admin());
create policy projects_delete on public.projects
  for delete using (public.is_admin());

-- Every other name the Excel or the photo folders use for a project.
create table public.project_aliases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  alias text not null check (char_length(btrim(alias)) between 1 and 120),
  created_at timestamptz not null default now()
);

create unique index project_aliases_project_key on public.project_aliases (project_id, public.name_key(alias));

alter table public.project_aliases enable row level security;

create policy project_aliases_select on public.project_aliases
  for select using (auth.uid() is not null);
create policy project_aliases_insert on public.project_aliases
  for insert with check (public.is_admin());
create policy project_aliases_update on public.project_aliases
  for update using (public.is_admin()) with check (public.is_admin());
create policy project_aliases_delete on public.project_aliases
  for delete using (public.is_admin());

-- ── cycles and imports ─────────────────────────────────────────────────────

create type public.cycle_state as enum ('open', 'closed', 'archived');
create type public.import_status as enum ('staged', 'applied', 'discarded');

create table public.cycles (
  id uuid primary key default gen_random_uuid(),
  -- e.g. Q3-2026; this is {{Date}} in the templates
  period_label text not null check (char_length(btrim(period_label)) between 1 and 40),
  state public.cycle_state not null default 'open',
  import_id uuid,
  opened_by uuid references public.profiles (id),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index cycles_period_key on public.cycles (public.name_key(period_label));
-- Only one cycle is open at a time.
create unique index cycles_one_open on public.cycles ((true)) where state = 'open';

create trigger cycles_updated_at
  before update on public.cycles
  for each row execute function public.set_updated_at();

alter table public.cycles enable row level security;

create policy cycles_select on public.cycles
  for select using (public.can_read_cycle_data());
create policy cycles_insert on public.cycles
  for insert with check (public.is_admin());
create policy cycles_update on public.cycles
  for update using (public.is_admin()) with check (public.is_admin());

-- An uploaded Excel, read in the browser, staged here for the preview, then
-- applied (or discarded). `payload` holds the adapter's fixed output shape.
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  period_label text not null check (char_length(btrim(period_label)) between 1 and 40),
  file_name text not null check (char_length(file_name) between 1 and 255),
  status public.import_status not null default 'staged',
  payload jsonb not null,
  -- counts and lists shown on the preview (new / changed / removed, warnings)
  summary jsonb not null default '{}'::jsonb,
  cycle_id uuid references public.cycles (id),
  staged_by uuid references public.profiles (id),
  staged_at timestamptz not null default now(),
  applied_by uuid references public.profiles (id),
  applied_at timestamptz
);

create index imports_staged_at_idx on public.imports (staged_at desc);

alter table public.imports enable row level security;

create policy imports_select on public.imports
  for select using (public.is_admin());
create policy imports_insert on public.imports
  for insert with check (public.is_admin() and staged_by = auth.uid());
create policy imports_update on public.imports
  for update using (public.is_admin()) with check (public.is_admin());

alter table public.cycles
  add constraint cycles_import_fkey foreign key (import_id) references public.imports (id);

-- One row per unit in the cycle, from the Excel.
create table public.cycle_units (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.cycles (id),
  unit_code text not null check (char_length(btrim(unit_code)) between 1 and 80),
  -- unit code normalised for matching (upper case, spaces/dots/underscores → "-")
  unit_key text not null,
  project_id uuid references public.projects (id) on delete set null,
  -- the project name exactly as the Excel wrote it
  project_name text not null default '',
  poc numeric check (poc is null or (poc >= 0 and poc <= 1)),
  status_text text not null default '',
  description text not null default '',
  delivery_date date,
  delivery_text text not null default '',
  source_sheet text not null default '',
  -- false = "Not this quarter" (Export = No in the Excel): no newsletter
  export_this_quarter boolean not null default true,
  -- every other Excel column, by header, already formatted for templates
  extra jsonb not null default '{}'::jsonb,
  -- no longer in the latest import of this cycle
  removed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cycle_id, unit_key)
);

create index cycle_units_project_idx on public.cycle_units (cycle_id, project_id);

create trigger cycle_units_updated_at
  before update on public.cycle_units
  for each row execute function public.set_updated_at();

alter table public.cycle_units enable row level security;

create policy cycle_units_select on public.cycle_units
  for select using (public.can_read_cycle_data());
create policy cycle_units_insert on public.cycle_units
  for insert with check (public.is_admin());
create policy cycle_units_update on public.cycle_units
  for update using (public.is_admin()) with check (public.is_admin());

-- The "Per Project" sheet, one set per cycle.
create table public.project_figures (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.cycles (id),
  project_id uuid references public.projects (id) on delete set null,
  project_name text not null check (char_length(btrim(project_name)) between 1 and 120),
  header text not null default '',
  poc numeric check (poc is null or (poc >= 0 and poc <= 1)),
  description text not null default '',
  removed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index project_figures_cycle_name on public.project_figures (cycle_id, public.name_key(project_name));

create trigger project_figures_updated_at
  before update on public.project_figures
  for each row execute function public.set_updated_at();

alter table public.project_figures enable row level security;

create policy project_figures_select on public.project_figures
  for select using (public.can_read_cycle_data());
create policy project_figures_insert on public.project_figures
  for insert with check (public.is_admin());
create policy project_figures_update on public.project_figures
  for update using (public.is_admin()) with check (public.is_admin());

-- ── settings (one row) ─────────────────────────────────────────────────────

create table public.app_settings (
  id boolean primary key default true check (id),
  -- photos: keep up to this long edge at this JPEG quality, unless keep_originals
  photo_max_edge integer not null default 4000 check (photo_max_edge between 1000 and 10000),
  photo_quality numeric not null default 0.92 check (photo_quality > 0.5 and photo_quality <= 1),
  photo_keep_originals boolean not null default false,
  -- CC'd on every Outlook draft, for all projects (DECISIONS 0007)
  cc_emails text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create trigger app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

alter table public.app_settings enable row level security;

create policy app_settings_select on public.app_settings
  for select using (public.is_admin());
create policy app_settings_update on public.app_settings
  for update using (public.is_admin()) with check (public.is_admin());

insert into public.app_settings (id) values (true) on conflict (id) do nothing;

-- ── applying a staged import (one transaction) ─────────────────────────────
-- SECURITY INVOKER: runs as the caller, so every write below goes through the
-- RLS policies above (admin only). The browser read the Excel and the server
-- action resolved projects; this only copies the staged rows in.
create or replace function public.apply_import(p_import_id uuid)
returns uuid
language plpgsql security invoker
set search_path = public
as $$
declare
  v_import public.imports%rowtype;
  v_cycle public.cycles%rowtype;
  v_other_open text;
  v_keys text[];
  v_names text[];
begin
  if not public.is_admin() then
    raise exception 'Only an admin can apply an import.' using errcode = '42501';
  end if;

  select * into v_import from public.imports where id = p_import_id for update;
  if not found then
    raise exception 'That import no longer exists.' using errcode = 'P0002';
  end if;
  if v_import.status <> 'staged' then
    raise exception 'This import was already applied or discarded.' using errcode = '22023';
  end if;

  select * into v_cycle from public.cycles
    where public.name_key(period_label) = public.name_key(v_import.period_label);
  if found and v_cycle.state <> 'open' then
    raise exception 'Cycle % is closed. Re-open it first.', v_cycle.period_label using errcode = '22023';
  end if;
  if not found then
    select period_label into v_other_open from public.cycles where state = 'open';
    if v_other_open is not null then
      raise exception 'Cycle % is still open. Close it before starting %.', v_other_open, v_import.period_label
        using errcode = '22023';
    end if;
    insert into public.cycles (period_label, opened_by)
      values (btrim(v_import.period_label), auth.uid())
      returning * into v_cycle;
  end if;

  insert into public.cycle_units as cu (
    cycle_id, unit_code, unit_key, project_id, project_name, poc, status_text, description,
    delivery_date, delivery_text, source_sheet, export_this_quarter, extra, removed
  )
  select v_cycle.id, u.unit_code, u.unit_key, u.project_id, coalesce(u.project_name, ''), u.poc,
         coalesce(u.status_text, ''), coalesce(u.description, ''), u.delivery_date,
         coalesce(u.delivery_text, ''), coalesce(u.source_sheet, ''),
         coalesce(u.export_this_quarter, true), coalesce(u.extra, '{}'::jsonb), false
  from jsonb_to_recordset(v_import.payload -> 'units') as u (
    unit_code text, unit_key text, project_id uuid, project_name text, poc numeric,
    status_text text, description text, delivery_date date, delivery_text text,
    source_sheet text, export_this_quarter boolean, extra jsonb
  )
  on conflict (cycle_id, unit_key) do update set
    unit_code = excluded.unit_code,
    project_id = excluded.project_id,
    project_name = excluded.project_name,
    poc = excluded.poc,
    status_text = excluded.status_text,
    description = excluded.description,
    delivery_date = excluded.delivery_date,
    delivery_text = excluded.delivery_text,
    source_sheet = excluded.source_sheet,
    export_this_quarter = excluded.export_this_quarter,
    extra = excluded.extra,
    removed = false;

  select coalesce(array_agg(u ->> 'unit_key'), '{}') into v_keys
    from jsonb_array_elements(v_import.payload -> 'units') as u;
  update public.cycle_units set removed = true
    where cycle_id = v_cycle.id and not removed and not (unit_key = any (v_keys));

  insert into public.project_figures as pf (cycle_id, project_id, project_name, header, poc, description, removed)
  select v_cycle.id, f.project_id, btrim(f.project_name), coalesce(f.header, ''), f.poc,
         coalesce(f.description, ''), false
  from jsonb_to_recordset(coalesce(v_import.payload -> 'figures', '[]'::jsonb)) as f (
    project_id uuid, project_name text, header text, poc numeric, description text
  )
  on conflict (cycle_id, public.name_key(project_name)) do update set
    project_id = excluded.project_id,
    project_name = excluded.project_name,
    header = excluded.header,
    poc = excluded.poc,
    description = excluded.description,
    removed = false;

  select coalesce(array_agg(public.name_key(f ->> 'project_name')), '{}') into v_names
    from jsonb_array_elements(coalesce(v_import.payload -> 'figures', '[]'::jsonb)) as f;
  update public.project_figures set removed = true
    where cycle_id = v_cycle.id and not removed and not (public.name_key(project_name) = any (v_names));

  update public.imports
    set status = 'applied', applied_by = auth.uid(), applied_at = now(), cycle_id = v_cycle.id
    where id = p_import_id;
  update public.cycles set import_id = p_import_id where id = v_cycle.id;

  return v_cycle.id;
end
$$;

revoke execute on function public.apply_import(uuid) from public, anon;
grant execute on function public.apply_import(uuid) to authenticated;

-- ── template files ─────────────────────────────────────────────────────────
-- Private bucket; files are fetched through short-lived signed links made by
-- a server action (never public links). Uploads come straight from the
-- browser (admin, designer). Files are never replaced or deleted here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'templates', 'templates', false, 52428800,
  array['application/vnd.openxmlformats-officedocument.presentationml.presentation']
)
on conflict (id) do nothing;

create policy templates_objects_select on storage.objects
  for select using (bucket_id = 'templates' and auth.uid() is not null);
create policy templates_objects_insert on storage.objects
  for insert with check (bucket_id = 'templates' and public.can_write_templates());

-- ── storage used (admin home) ──────────────────────────────────────────────
create or replace function public.storage_usage()
returns table (bucket text, files bigint, bytes bigint)
language plpgsql security definer stable
set search_path = public, storage
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can see the storage used.' using errcode = '42501';
  end if;
  return query
    select o.bucket_id::text, count(*)::bigint,
           coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
    from storage.objects o
    group by o.bucket_id
    order by 1;
end
$$;
revoke execute on function public.storage_usage() from public, anon;
grant execute on function public.storage_usage() to authenticated;

-- ── Excel column headers for the template check ────────────────────────────
-- A designer may use any column of the quarter's Excel as a field, by its
-- header. Designers cannot read unit data, so this hands them the open
-- cycle's column NAMES only (no values).
create or replace function public.current_excel_headers()
returns text[]
language sql security definer stable
set search_path = public
as $$
  select coalesce(array_agg(distinct k order by k), '{}')
  from public.cycles c
  join public.cycle_units u on u.cycle_id = c.id and not u.removed
  cross join lateral jsonb_object_keys(u.extra) as k
  where c.state = 'open' and auth.uid() is not null
$$;
revoke execute on function public.current_excel_headers() from public, anon;
grant execute on function public.current_excel_headers() to authenticated;
