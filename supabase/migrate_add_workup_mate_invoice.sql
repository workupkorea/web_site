-- 메이트 송장 출력 상태. 여러 번 실행해도 안전하다.
do $$
begin
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'mate_activities' and column_name = 'invoice_tracked') then
    alter table public.mate_activities add column invoice_tracked boolean not null default true;
    alter table public.mate_activity_responses add column invoice_printed_at timestamptz;
    alter table public.mate_activity_responses add column first_responded_at timestamptz;
    update public.mate_activity_responses set first_responded_at = updated_at;
    alter table public.mate_activity_responses alter column first_responded_at set default now();
    -- 적용 시점에 이미 진행 중인 1회차는 출력 기록이 없으므로 '데이터 없음'으로 둔다.
    update public.mate_activities set invoice_tracked = false where coalesce(display_no, activity_no) = 1;
  end if;
end $$;

-- 송장을 다시 받은 시각(재출력 표시)
alter table public.mate_activity_responses add column if not exists invoice_reprinted_at timestamptz;
