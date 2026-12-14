-- Archiving a closed cycle (docs/plans/004-archive.md): unused photos and the
-- PowerPoint of converted newsletters are removed; chosen photos and the
-- final PDF/JPEG are kept. Admin only (docs/SPEC.md role matrix). The files
-- are removed by the app through Storage; these functions say which.

alter table public.cycles
  add column archived_at timestamptz,
  add column archived_by uuid references public.profiles (id);

-- The PowerPoint file was removed when its cycle was archived.
alter table public.newsletters
  add column pptx_removed_at timestamptz;

-- What archiving would remove and keep, with sizes, for the dialog.
create or replace function public.cycle_archive_summary(p_cycle_id uuid)
returns table (
  photos_remove bigint,
  photos_remove_bytes bigint,
  photos_keep bigint,
  pptx_remove bigint,
  pptx_remove_bytes bigint,
  pptx_keep bigint
)
language plpgsql security definer stable
set search_path = public, storage
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can archive a cycle.' using errcode = '42501';
  end if;
  return query
    with ph as (
      select p.storage_path,
             exists (select 1 from public.unit_photos l
                     where l.photo_id = p.id and l.slot is not null) as chosen
      from public.photos p
      where p.cycle_id = p_cycle_id
    ),
    nl as (
      select n.storage_path,
             (n.pdf_path is not null and n.jpg_path is not null) as converted
      from public.newsletters n
      where n.cycle_id = p_cycle_id and n.pptx_removed_at is null
    )
    select
      (select count(*) from ph where not chosen)::bigint,
      (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from ph
         join storage.objects o on o.bucket_id = 'photos' and o.name = ph.storage_path
         where not ph.chosen)::bigint,
      (select count(*) from ph where chosen)::bigint,
      (select count(*) from nl where converted)::bigint,
      (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from nl
         join storage.objects o on o.bucket_id = 'newsletters' and o.name = nl.storage_path
         where nl.converted)::bigint,
      (select count(*) from nl where not converted)::bigint;
end
$$;
revoke execute on function public.cycle_archive_summary(uuid) from public, anon;
grant execute on function public.cycle_archive_summary(uuid) to authenticated;

-- The next files archiving removes: unused photos, then converted PowerPoints.
create or replace function public.cycle_archive_batch(p_cycle_id uuid, p_limit integer)
returns table (kind text, id uuid, path text)
language plpgsql security definer stable
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can archive a cycle.' using errcode = '42501';
  end if;
  return query
    (select 'photo'::text, p.id, p.storage_path
     from public.photos p
     where p.cycle_id = p_cycle_id
       and not exists (select 1 from public.unit_photos l
                       where l.photo_id = p.id and l.slot is not null)
     order by p.storage_path
     limit greatest(1, least(p_limit, 500)))
    union all
    (select 'pptx'::text, n.id, n.storage_path
     from public.newsletters n
     where n.cycle_id = p_cycle_id and n.pptx_removed_at is null
       and n.pdf_path is not null and n.jpg_path is not null
     order by n.storage_path
     limit greatest(1, least(p_limit, 500)));
end
$$;
revoke execute on function public.cycle_archive_batch(uuid, integer) from public, anon;
grant execute on function public.cycle_archive_batch(uuid, integer) to authenticated;
