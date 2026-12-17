-- Keep activity_no as the stable internal key for existing responses and images.
alter table public.mate_activities
  add column if not exists display_no integer check (display_no between 1 and 999),
  add column if not exists target_feed_styles text[] check (target_feed_styles <@ array['outdoor','work','lifestyle']::text[]);
