begin;

alter table public.mate_activities
  add column if not exists product_image_versions uuid[] not null default '{}',
  add column if not exists product_images_webp jsonb not null default '{}'::jsonb,
  add column if not exists product_image_owners jsonb not null default '{}'::jsonb,
  add column if not exists response_deadline date,
  add column if not exists result_deadline date,
  add column if not exists product_pick_count smallint;

alter table public.mate_activity_responses
  add column if not exists decline_reason text;

commit;
