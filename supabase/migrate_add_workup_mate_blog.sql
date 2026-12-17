-- 메이트 SNS 칸에 인스타 아이디 외에 블로그 주소(https://...)도 저장할 수 있게 한다.
alter table public.mate_applications drop constraint if exists mate_applications_sns_id_check;
alter table public.mate_applications add constraint mate_applications_sns_id_check
  check (sns_id ~ '^[a-z0-9._]{1,30}$' or (sns_id ~ '^https://[^[:space:]]+$' and char_length(sns_id) <= 200));
