-- Multimodal separated image/text search, Hybrid FTS+Vector RRF, transparent match reasons,
-- and proactive anti-spam AI match radar notifications.

create table if not exists public.ai_match_alerts (
  notified_report_id uuid not null references public.reports(id) on delete cascade,
  matched_report_id uuid not null references public.reports(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (notified_report_id, matched_report_id)
);

alter table public.ai_match_alerts enable row level security;

drop function if exists public.semantic_search(extensions.vector, text, text, text, text);

create function public.semantic_search(
  p_vector extensions.vector(768),
  p_kind text default null,
  p_category text default null,
  p_area text default null,
  p_model text default null,
  p_image_vector extensions.vector(768) default null,
  p_text_vector extensions.vector(768) default null,
  p_query text default null,
  p_limit int default 5
)
returns table(
  id uuid,
  title text,
  kind text,
  category text,
  area text,
  occurred_at timestamptz,
  score double precision,
  reasons text[]
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_limit int := greatest(1, least(coalesce(p_limit, 5), 24));
  v_query text := nullif(trim(coalesce(p_query, '')), '');
  v_tsquery tsquery := case
    when nullif(trim(coalesce(p_query, '')), '') is not null
    then websearch_to_tsquery('simple', trim(p_query))
    else null
  end;
begin
  perform public.require_active();
  return query
  with scored as (
    select
      r.id,
      r.title,
      r.kind,
      r.category,
      r.area,
      r.occurred_at,
      (1 - (e.vector <=> p_vector))::float8 as combined_sim,
      case
        when p_image_vector is not null and e.image_vector is not null
          then (1 - (e.image_vector <=> p_image_vector))::float8
        when p_image_vector is not null and e.text_vector is not null
          then (0.92 * (1 - (e.text_vector <=> p_image_vector)))::float8
        else null
      end as img_sim,
      case
        when p_text_vector is not null and e.text_vector is not null
          then (1 - (e.text_vector <=> p_text_vector))::float8
        when p_text_vector is not null and e.image_vector is not null
          then (0.92 * (1 - (e.image_vector <=> p_text_vector)))::float8
        else null
      end as txt_sim,
      case
        when v_tsquery is not null and r.search_document @@ v_tsquery
          then least(1.0, ts_rank_cd(r.search_document, v_tsquery))::float8
        else 0.0::float8
      end as fts_rank,
      (p_category is not null and r.category = p_category) as cat_match,
      (p_area is not null and trim(p_area) <> '' and r.area ilike '%' || trim(p_area) || '%') as area_match
    from embeddings e
    join reports r on r.id = e.report_id
    join profiles p on p.id = r.owner_id
    where r.status = 'open'
      and not r.hidden
      and not p.suspended
      and e.revision = r.revision
      and (p_model is null or e.model_revision = p_model)
      and (p_kind is null or r.kind = p_kind)
      and (p_category is null or r.category = p_category)
      and (p_area is null or trim(p_area) = '' or r.area ilike '%' || trim(p_area) || '%')
  ),
  ranked as (
    select
      s.*,
      (
        case
          when p_image_vector is not null and p_text_vector is null
            then coalesce(s.img_sim, s.combined_sim) * 0.85
          when p_image_vector is not null and p_text_vector is not null
            then (coalesce(s.img_sim, s.combined_sim) * 0.50 + coalesce(s.txt_sim, s.combined_sim) * 0.35)
          else greatest(s.combined_sim, coalesce(s.txt_sim, s.combined_sim)) * 0.78 + s.fts_rank * 0.12
        end
        + case when s.cat_match then 0.07 else 0 end
        + case when s.area_match then 0.05 else 0 end
      )::float8 as final_score,
      row_number() over (
        order by
          case
            when p_image_vector is not null and p_text_vector is null
              then coalesce(s.img_sim, s.combined_sim)
            else greatest(s.combined_sim, coalesce(s.txt_sim, s.combined_sim))
          end desc,
          s.id
      ) as vec_rank,
      case
        when s.fts_rank > 0
        then row_number() over (order by s.fts_rank desc, s.id)
        else null
      end as kw_rank
    from scored s
  )
  select
    rk.id,
    rk.title,
    rk.kind,
    rk.category,
    rk.area,
    rk.occurred_at,
    (
      rk.final_score
      + case when rk.kw_rank is not null then (1.0 / (60.0 + rk.kw_rank)) * 0.35 else 0 end
      + (1.0 / (60.0 + rk.vec_rank)) * 0.15
    )::float8 as score,
    array_remove(ARRAY[
      case when rk.img_sim is not null and rk.img_sim >= 0.35 then 'Tương đồng hình ảnh' else null end,
      case when (rk.txt_sim is not null and rk.txt_sim >= 0.35) or rk.combined_sim >= 0.40 then 'Khớp mô tả' else null end,
      case when rk.fts_rank > 0 then 'Khớp từ khóa' else null end,
      case when rk.cat_match then 'Cùng danh mục' else null end,
      case when rk.area_match then 'Cùng khu vực' else null end
    ], null) as reasons
  from ranked rk
  order by score desc, rk.id
  limit v_limit;
end $$;

drop function if exists public.get_suggestions(uuid);

create function public.get_suggestions(p_report_id uuid)
returns table(
  id uuid,
  title text,
  kind text,
  category text,
  area text,
  occurred_at timestamptz,
  score double precision,
  reasons text[]
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  perform public.require_active();
  if not public.can_read_report(p_report_id) then
    raise exception 'Không có quyền' using errcode = '42501';
  end if;
  return query
  with cand as (
    select
      r.id,
      r.title,
      r.kind,
      r.category,
      r.area,
      r.occurred_at,
      (1 - (e.vector <=> s.vector))::float8 as combined_sim,
      case
        when e.image_vector is not null and s.image_vector is not null
          then (1 - (e.image_vector <=> s.image_vector))::float8
        else null
      end as img_sim,
      (r.category = src.category) as cat_match,
      (lower(trim(r.area)) = lower(trim(src.area)) and trim(src.area) <> '') as area_match,
      exp(-abs(extract(epoch from r.occurred_at - src.occurred_at)) / 604800.0)::float8 as time_prox
    from reports src
    join embeddings s on s.report_id = src.id and s.revision = src.revision
    join reports r on r.kind <> src.kind and r.id <> src.id
    join embeddings e on e.report_id = r.id and e.revision = r.revision and e.model_revision = s.model_revision
    join profiles p on p.id = r.owner_id
    where src.id = p_report_id
      and src.status = 'open'
      and not src.hidden
      and r.status = 'open'
      and not r.hidden
      and not p.suspended
  )
  select
    c.id,
    c.title,
    c.kind,
    c.category,
    c.area,
    c.occurred_at,
    (
      (case when c.img_sim is not null then (c.img_sim * 0.45 + c.combined_sim * 0.30) else c.combined_sim * 0.75 end)
      + case when c.cat_match then 0.12 else 0 end
      + case when c.area_match then 0.08 else 0 end
      + 0.05 * c.time_prox
    )::float8 as score,
    array_remove(ARRAY[
      case when c.img_sim is not null and c.img_sim >= 0.40 then 'Tương đồng hình ảnh' else null end,
      case when c.combined_sim >= 0.40 then 'Khớp mô tả' else null end,
      case when c.cat_match then 'Cùng danh mục' else null end,
      case when c.area_match then 'Cùng khu vực' else null end,
      case when c.time_prox >= 0.65 then 'Gần thời điểm' else null end
    ], null) as reasons
  from cand c
  order by score desc, c.id
  limit 5;
end $$;

create or replace function public.finish_ai_job(
  p_job bigint,
  p_lease uuid,
  p_vector extensions.vector(768),
  p_image extensions.vector(768),
  p_text extensions.vector(768),
  p_model text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  j ai_jobs;
  r reports;
  m record;
  v_alert_count int;
begin
  -- Same lock order as report edits: report first, then job.
  select * into r from reports where id = (select report_id from ai_jobs where id = p_job) for update;
  select * into j from ai_jobs where id = p_job for update;
  if j.status <> 'running' or j.lease_token is distinct from p_lease or j.lease_until < now() then
    return false;
  end if;
  if r.revision <> j.revision or r.status <> 'open' or r.hidden then
    update ai_jobs set status = 'done' where id = j.id;
    return false;
  end if;

  insert into embeddings(report_id, revision, model_revision, vector, image_vector, text_vector)
  values(r.id, r.revision, p_model, p_vector, p_image, p_text)
  on conflict(report_id) do update
    set revision = excluded.revision,
        model_revision = excluded.model_revision,
        vector = excluded.vector,
        image_vector = excluded.image_vector,
        text_vector = excluded.text_vector,
        updated_at = now();

  update reports set ai_status = 'ready' where id = r.id;
  update ai_jobs set status = 'done', lease_until = null where id = j.id;

  -- Versioned cache. Live suggestions also validate both revisions and current visibility.
  delete from matches where source_id = r.id or candidate_id = r.id;
  insert into matches(source_id, candidate_id, source_revision, candidate_revision, score)
  select
    r.id,
    c.id,
    r.revision,
    c.revision,
    1 - (e.vector <=> p_vector)
  from reports c
  join embeddings e on e.report_id = c.id and e.revision = c.revision
  where c.kind <> r.kind
    and c.status = 'open'
    and not c.hidden
    and e.model_revision = p_model
  order by e.vector <=> p_vector
  limit 5;

  -- Proactive AI Match Radar: notify opposite-kind open report owners on high-confidence matches
  -- with anti-spam deduplication (unique pair + max 3 AI alerts per open report).
  for m in
    select
      c.id as target_report_id,
      c.owner_id as target_owner_id,
      c.title as target_title,
      (
        (1 - (e.vector <=> p_vector)) * 0.80
        + case when c.category = r.category then 0.12 else 0 end
        + case when lower(trim(c.area)) = lower(trim(r.area)) and trim(r.area) <> '' then 0.08 else 0 end
      )::float8 as radar_score
    from reports c
    join embeddings e on e.report_id = c.id and e.revision = c.revision and e.model_revision = p_model
    join profiles p on p.id = c.owner_id
    where c.kind <> r.kind
      and c.owner_id <> r.owner_id
      and c.status = 'open'
      and not c.hidden
      and not p.suspended
      and not exists (
        select 1 from ai_match_alerts a
        where a.notified_report_id = c.id and a.matched_report_id = r.id
      )
    order by radar_score desc, c.id
    limit 2
  loop
    if m.radar_score >= 0.78 then
      select count(*) into v_alert_count from ai_match_alerts where notified_report_id = m.target_report_id;
      if v_alert_count < 3 then
        insert into ai_match_alerts(notified_report_id, matched_report_id)
        values (m.target_report_id, r.id)
        on conflict do nothing;

        perform public.notify(
          m.target_owner_id,
          'Gợi ý AI mới: Có tin '
            || case when r.kind = 'FOUND' then 'nhặt được' else 'mất đồ' end
            || ' có thể liên quan đến "' || left(m.target_title, 48) || '"',
          null,
          r.id
        );
      end if;
    end if;
  end loop;

  return true;
end $$;

revoke execute on function public.semantic_search(extensions.vector, text, text, text, text, extensions.vector, extensions.vector, text, int), public.get_suggestions(uuid) from public, anon;
grant execute on function public.semantic_search(extensions.vector, text, text, text, text, extensions.vector, extensions.vector, text, int), public.get_suggestions(uuid) to authenticated;

-- Rebuild open report vectors for multi-crop salience preprocessing (:pad64-salience-v2).
update public.reports set revision = revision + 1, ai_status = 'pending' where status = 'open' and not hidden;
