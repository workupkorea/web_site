-- 활동 회차는 전체 공개 없이, 제품을 지정받은 선정 메이트에게만 나간다. 참여 집계와 비용도 사람별로 센다.
begin;

-- 처음 적용할 때만: 이미 공개·종료됐거나 응답이 있는 회차는 기존 대상에게 전체 제품을 지정해 둔다.
do $$
begin
  if to_regclass('public.mate_activity_assignments') is null then
    create table public.mate_activity_assignments (
      round integer not null,
      activity_no integer not null,
      application_id uuid not null,
      product_ids text[] not null check (cardinality(product_ids) between 1 and 20),
      primary key (round, activity_no, application_id),
      foreign key (round, activity_no) references public.mate_activities (round, activity_no) on delete cascade,
      foreign key (round, application_id) references public.mate_applications (round, id) on delete cascade
    );

    insert into public.mate_activity_assignments (round, activity_no, application_id, product_ids)
    select activity.round, activity.activity_no, application.id,
      array['main'] || array(select item->>'id' from jsonb_array_elements(activity.additional_products) with ordinality as entry(item, ord) order by entry.ord)
    from public.mate_activities as activity
    join public.mate_applications as application on application.round = activity.round
    where (application.status = 'selected' and (activity.published or activity.closed_at is not null))
      or exists (select 1 from public.mate_activity_responses as response
        where response.round = activity.round and response.activity_no = activity.activity_no
          and response.application_id = application.id);

    alter table public.mate_activity_analysis_archive add column if not exists products_cost bigint;

    update public.mate_activity_analysis_archive as archive
    set products_cost = case
      when archive.joined = 0 then 0
      when activity.unit_cost is not null and not exists (
        select 1 from jsonb_array_elements(activity.additional_products) as item where item->>'unit_cost' is null)
      then archive.joined * (activity.unit_cost + coalesce((
        select sum((item->>'unit_cost')::bigint) from jsonb_array_elements(activity.additional_products) as item), 0))
    end
    from public.mate_activities as activity
    where activity.round = archive.round and activity.activity_no = archive.activity_no;
  end if;
end;
$$;

alter table public.mate_activity_assignments enable row level security;
revoke all on table public.mate_activity_assignments from public, anon, authenticated;
grant select, insert, update, delete on table public.mate_activity_assignments to service_role;
grant delete on table public.mate_activity_responses to service_role;

-- 한 사람이 받는 제품 목록(기본 제품 먼저). 지정이 없으면 빈 배열.
create or replace function public.mate_assigned_products(p_round integer, p_activity_no integer, p_application_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(product.item order by product.ord), '[]'::jsonb)
  from public.mate_activity_assignments as assignment
  join public.mate_activities as activity
    on activity.round = assignment.round and activity.activity_no = assignment.activity_no
  cross join lateral (
    select 0::bigint as ord, jsonb_build_object('id', 'main', 'name', activity.product_name,
      'size_options', to_jsonb(activity.size_options), 'color_options', to_jsonb(activity.color_options),
      'unit_cost', activity.unit_cost) as item
    union all
    select entry.ord, entry.item
    from jsonb_array_elements(activity.additional_products) with ordinality as entry(item, ord)
  ) as product
  where assignment.round = p_round and assignment.activity_no = p_activity_no
    and assignment.application_id = p_application_id
    and product.item->>'id' = any(assignment.product_ids);
$$;

-- 제품 지정/해제. 내용이 바뀌면 이전 응답을 지우고, 결과물을 낸 사람은 건드리지 않는다.
create or replace function public.set_mate_activity_assignments(
  p_round integer, p_activity_no integer, p_application_ids uuid[], p_product_ids text[]
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  activity public.mate_activities%rowtype;
  target uuid;
  picked text[];
  previous text[];
  changed integer := 0;
  skipped integer := 0;
begin
  select * into activity from public.mate_activities
    where round = p_round and activity_no = p_activity_no for update;
  if not found or activity.closed_at is not null then return null; end if;

  select coalesce(array_agg(product.id order by product.ord), '{}') into picked
  from (
    select 'main'::text as id, 0::bigint as ord
    union all
    select entry.item->>'id', entry.ord
    from jsonb_array_elements(activity.additional_products) with ordinality as entry(item, ord)
  ) as product
  where product.id = any(p_product_ids);
  if cardinality(picked) <> cardinality(p_product_ids) then return null; end if;

  for target in select id from public.mate_applications
    where round = p_round and id = any(p_application_ids) and status = 'selected'
  loop
    select product_ids into previous from public.mate_activity_assignments
      where round = p_round and activity_no = p_activity_no and application_id = target;
    if coalesce(previous, '{}') = picked then continue; end if;

    if exists (select 1 from public.mate_activity_responses
      where round = p_round and activity_no = p_activity_no and application_id = target
        and result_instagram_url is not null) then
      skipped := skipped + 1;
      continue;
    end if;

    delete from public.mate_activity_responses
      where round = p_round and activity_no = p_activity_no and application_id = target;
    if cardinality(picked) = 0 then
      delete from public.mate_activity_assignments
        where round = p_round and activity_no = p_activity_no and application_id = target;
    else
      insert into public.mate_activity_assignments (round, activity_no, application_id, product_ids)
      values (p_round, p_activity_no, target, picked)
      on conflict (round, activity_no, application_id) do update set product_ids = excluded.product_ids;
    end if;
    changed := changed + 1;
  end loop;
  return jsonb_build_object('changed', changed, 'skipped', skipped);
end;
$$;

create or replace function public.save_mate_activity_response(
  p_round integer, p_activity_no integer, p_application_id uuid, p_choice text, p_size text,
  p_link_version integer, p_color text, p_additional_selections jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  assigned jsonb;
  primary_product jsonb;
  extras jsonb;
  product jsonb;
  selection jsonb;
  normalized jsonb := '[]';
  selected_size text;
  selected_color text;
begin
  perform 1 from public.mate_activities
    where round = p_round and activity_no = p_activity_no and published for share;
  if not found then return null; end if;

  perform 1 from public.mate_applications
    where round = p_round and id = p_application_id and status = 'selected'
      and link_version = p_link_version
      and retain_through >= (statement_timestamp() at time zone 'Asia/Seoul')::date for share;
  if not found or jsonb_typeof(p_additional_selections) is distinct from 'array' then return null; end if;

  assigned := public.mate_assigned_products(p_round, p_activity_no, p_application_id);
  if jsonb_array_length(assigned) = 0 then return null; end if;
  primary_product := assigned->0;
  extras := assigned - 0;

  if p_choice = 'yes' then
    if p_size is null
      or (jsonb_array_length(primary_product->'size_options') > 0 and not ((primary_product->'size_options') ? p_size))
      or (jsonb_array_length(primary_product->'color_options') > 0 and (p_color is null or not ((primary_product->'color_options') ? p_color)))
      or jsonb_array_length(p_additional_selections) <> jsonb_array_length(extras) then
      return null;
    end if;
    for product in select value from jsonb_array_elements(extras)
    loop
      select value into selection from jsonb_array_elements(p_additional_selections)
        where value->>'product_id' = product->>'id';
      if not found then return null; end if;
      selected_size := selection->>'size';
      selected_color := selection->>'color';
      if nullif(selected_size, '') is null or char_length(selected_size) > 60 or char_length(selected_color) > 60
        or (jsonb_array_length(product->'size_options') > 0 and not ((product->'size_options') ? selected_size))
        or (jsonb_array_length(product->'color_options') > 0 and (selected_color is null or not ((product->'color_options') ? selected_color))) then
        return null;
      end if;
      normalized := normalized || jsonb_build_array(jsonb_build_object(
        'product_id', product->>'id', 'product_name', product->>'name', 'size', selected_size, 'color', selected_color));
    end loop;
  elsif p_choice is distinct from 'no' or p_size is not null or p_color is not null or jsonb_array_length(p_additional_selections) <> 0 then
    return null;
  end if;

  insert into public.mate_activity_responses (round, activity_no, application_id, choice, size, color, additional_selections)
  values (p_round, p_activity_no, p_application_id, p_choice, p_size, p_color, normalized)
  on conflict (round, activity_no, application_id) do update
    set choice = excluded.choice, size = excluded.size, color = excluded.color,
      additional_selections = excluded.additional_selections, updated_at = now();
  return normalized;
end;
$$;

drop function if exists public.mate_activity_progress(integer);
create function public.mate_activity_progress(p_round integer)
returns table (activity_no integer, eligible bigint, joined bigint, declined bigint, submitted bigint, products_cost bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with targets as (
    select assignment.activity_no, assignment.application_id,
      public.mate_assigned_products(p_round, assignment.activity_no, assignment.application_id) as products
    from public.mate_activity_assignments as assignment
    join public.mate_applications as application
      on application.round = assignment.round and application.id = assignment.application_id
        and application.status = 'selected'
    where assignment.round = p_round
  ), answers as (
    select target.activity_no,
      count(*) as eligible,
      count(*) filter (where response.choice = 'yes') as joined,
      count(*) filter (where response.choice = 'no') as declined,
      count(*) filter (where response.choice = 'yes' and response.result_instagram_url is not null) as submitted,
      count(*) filter (where response.choice = 'yes' and cost.total is null) as unpriced,
      coalesce(sum(cost.total) filter (where response.choice = 'yes'), 0) as total
    from targets as target
    cross join lateral (
      select case when bool_and(item->>'unit_cost' is not null) then sum((item->>'unit_cost')::bigint) end as total
      from jsonb_array_elements(target.products) as item
    ) as cost
    left join public.mate_activity_responses as response
      on response.round = p_round and response.activity_no = target.activity_no
        and response.application_id = target.application_id
    where jsonb_array_length(target.products) > 0
    group by target.activity_no
  )
  select activity.activity_no,
    coalesce(archive.eligible, answers.eligible, 0),
    coalesce(archive.joined, answers.joined, 0),
    coalesce(archive.declined, answers.declined, 0),
    coalesce(archive.submitted, answers.submitted, 0),
    case
      when archive.round is not null then archive.products_cost
      when coalesce(answers.unpriced, 0) > 0 then null
      else coalesce(answers.total, 0)::bigint
    end
  from public.mate_activities as activity
  left join answers on activity.activity_no = answers.activity_no
  left join public.mate_activity_analysis_archive archive
    on archive.round = activity.round and archive.activity_no = activity.activity_no
  where activity.round = p_round
  order by activity.activity_no;
$$;

create or replace function public.archive_expired_mate_activity_counts()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.mate_activity_analysis_archive (round, activity_no, eligible, joined, declined, submitted, products_cost)
  select cohort.round, progress.activity_no, progress.eligible, progress.joined, progress.declined, progress.submitted, progress.products_cost
  from public.mate_rounds cohort
  cross join lateral public.mate_activity_progress(cohort.round) progress
  where cohort.retain_through < (statement_timestamp() at time zone 'Asia/Seoul')::date
    and not exists (
      select 1 from public.mate_activity_analysis_archive archive
      where archive.round = cohort.round and archive.activity_no = progress.activity_no
    )
  on conflict (round, activity_no) do nothing;
  return null;
end;
$$;

revoke all on function public.mate_assigned_products(integer, integer, uuid) from public, anon, authenticated;
revoke all on function public.set_mate_activity_assignments(integer, integer, uuid[], text[]) from public, anon, authenticated;
revoke all on function public.save_mate_activity_response(integer, integer, uuid, text, text, integer, text, jsonb) from public, anon, authenticated;
revoke all on function public.mate_activity_progress(integer) from public, anon, authenticated;
grant execute on function public.mate_assigned_products(integer, integer, uuid) to service_role;
grant execute on function public.set_mate_activity_assignments(integer, integer, uuid[], text[]) to service_role;
grant execute on function public.save_mate_activity_response(integer, integer, uuid, text, text, integer, text, jsonb) to service_role;
grant execute on function public.mate_activity_progress(integer) to service_role;

commit;
