-- The 21 projects from Newsletter Studio v1.0 (Kickoff pack/reference/config/projects.json),
-- with every other name the Excel and the photo folders use for them, and the
-- unit-code pattern that splits Kamaran K5 / K6. Which template each project
-- uses is set by `pnpm load-templates` (the template files are not database
-- rows). Re-running is harmless: existing names are left alone.

insert into public.projects (name, unit_pattern, sort_order)
values
  ('Art Island', null, 10),
  ('Fairway SF', null, 20),
  ('Fanadir Seafront', null, 30),
  ('Fanadir Shores', null, 40),
  ('Kamaran K5', '^K[1-5]-', 50),
  ('Kamaran K6', '^K6-', 60),
  ('North Bay 1', null, 70),
  ('North Bay 2', null, 80),
  ('Shedwan Pocket', null, 90),
  ('Sheraton Miramar', null, 100),
  ('The Nines Pocket 02', null, 110),
  ('Tuban Apartments', null, 120),
  ('Tuban Townhouses', null, 130),
  ('Tuban Villas', null, 140),
  ('Special Units', null, 150),
  ('Ancient Sands', null, 160),
  ('Ancient Hill', null, 170),
  ('ASB3', null, 180),
  ('Cyan the Range', null, 190),
  ('Fanadir Marina', null, 200),
  ('New Sabina', null, 210)
on conflict do nothing;

insert into public.project_aliases (project_id, alias)
select p.id, a.alias
from (values
  ('Fairway SF', 'Fairways'),
  ('Fairway SF', 'Fairway'),
  ('Fanadir Seafront', 'FSF'),
  ('Fanadir Seafront', 'Fanadir Seafront Villa'),
  ('Fanadir Seafront', 'Fanadir Seafront Villas'),
  ('Kamaran K5', 'Kamaran 5'),
  ('Kamaran K5', 'Kamaran'),
  ('Kamaran K6', 'Kamaran 6'),
  ('North Bay 1', 'North Bay'),
  ('Shedwan Pocket', 'Shedwan'),
  ('Sheraton Miramar', 'Miramar'),
  ('The Nines Pocket 02', 'The Nines'),
  ('Tuban Apartments', 'Tuban 1 Apt'),
  ('Tuban Apartments', 'Tuban Apt'),
  ('Tuban Townhouses', 'Tuban 1 TH'),
  ('Tuban Townhouses', 'Tuban TH'),
  ('Tuban Villas', 'Tuban 1 SA'),
  ('Cyan the Range', 'Cyan')
) as a (project, alias)
join public.projects p on public.name_key(p.name) = public.name_key(a.project)
on conflict do nothing;
