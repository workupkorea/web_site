create table public.mate_short_links (
  code text primary key check (code ~ '^[A-Za-z0-9_-]{16}$'),
  application_id uuid not null references public.mate_applications(id) on delete cascade,
  link_version integer not null check (link_version >= 0 and link_version < 999999999),
  created_at timestamptz not null default now(),
  unique (application_id, link_version)
);
alter table public.mate_short_links enable row level security;
revoke all on table public.mate_short_links from public, anon, authenticated;
grant select, insert on table public.mate_short_links to service_role;
