-- 지난 시즌 입고 자료 보관 (시트 연결 해제 전에 1회 실행). 이미 보관한 시즌은 덮어쓰지 않는다.
create table if not exists public.arrival_season_snapshots (
  season    text primary key,
  products  jsonb not null,
  overrides jsonb not null,
  saved_at  timestamptz not null default now()
);
-- 원가·공급가가 들어 있으므로 정책 없이 RLS를 켜서 서버(service role)만 접근하게 한다
alter table public.arrival_season_snapshots enable row level security;

insert into public.arrival_season_snapshots (season, products, overrides)
select '26FW',
  (select jsonb_agg(to_jsonb(p) order by p.arrival_date, p.brand, p.product_name) from public.arrival_products p),
  (select coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb) from public.arrival_overrides o)
on conflict (season) do nothing;

-- 현재 시즌과 연결된 구글 시트 (관리자 "시즌 추가"로 변경)
create table if not exists public.arrival_season_config (
  id          int primary key default 1 check (id = 1),
  data_season text not null,
  sheet       jsonb,
  switching   boolean not null default false
);
alter table public.arrival_season_config enable row level security;
insert into public.arrival_season_config (id, data_season) values (1, '26FW') on conflict (id) do nothing;

-- SQL로 만든 테이블은 서버(service role)에도 권한이 없어 직접 부여한다 (anon·authenticated에는 주지 않음)
grant select, insert, update, delete on public.arrival_season_snapshots, public.arrival_season_config to service_role;

select season, jsonb_array_length(products) as 상품수, jsonb_array_length(overrides) as 수정내용수, saved_at
from public.arrival_season_snapshots;
