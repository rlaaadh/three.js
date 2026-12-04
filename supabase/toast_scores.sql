-- 길거리 토스트 "최고의 요리" 랭킹 테이블
-- Supabase 대시보드 → SQL Editor → New query 에 붙여 넣고 Run 하면 돼요. (여러 번 실행해도 괜찮아요)
-- 누구나 "읽기"와 submit_toast_score 함수로 "등록"만 할 수 있어요. 같은 닉네임은 더 좋은 기록일 때만 바뀌어요.
-- 1분 동안 목표 금액(지금 5,000원)을 넘긴 판만 올라가요.
-- 순위: 모은 돈이 많은 순 → 같으면 목표 금액까지 걸린 시간(time_sec)이 짧은 순.
-- 예전 "빨리 만들기 랭킹"(토스트 개수 칸이 있던 것)을 이미 만들어 뒀어도, 이 파일을 다시 실행하면 새 방식으로 바뀌어요.

create table if not exists public.toast_scores (
  id bigint generated always as identity primary key,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 12),
  money int not null check (money between 1000 and 1000000),
  time_sec numeric(5, 1) not null check (time_sec between 1 and 120), -- 목표 금액까지 걸린 시간 (제한 시간 1분)
  created_at timestamptz not null default now()
);

-- 예전 방식에서 바뀌는 것: 토스트 개수 칸 · 예전 정렬 · 예전 등록 함수 지우기
drop function if exists public.submit_toast_score(text, int, int, numeric);
drop index if exists public.toast_scores_rank_idx;
alter table public.toast_scores drop column if exists toasts;

-- 순위 정렬용
create index if not exists toast_scores_money_rank_idx
  on public.toast_scores (money desc, time_sec asc, created_at);

-- 같은 닉네임은 한 줄만
create unique index if not exists toast_scores_nickname_key on public.toast_scores (nickname);

-- 행 단위 권한(RLS): 켜 두면 아래 정책에 맞는 것만 허용돼요
alter table public.toast_scores enable row level security;

drop policy if exists "누구나 토스트 랭킹 보기" on public.toast_scores;
create policy "누구나 토스트 랭킹 보기"
  on public.toast_scores for select
  to anon, authenticated
  using (true);

-- 등록: 처음이면 추가, 더 좋으면 갱신, 아니면 그대로 ('inserted' · 'updated' · 'kept')
-- 순위와 같은 기준이에요: 모은 돈 많은 순 → 걸린 시간 짧은 순
create or replace function public.submit_toast_score(
  p_nickname text,
  p_money int,
  p_time_sec numeric
) returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  p_nickname := btrim(p_nickname);
  insert into toast_scores (nickname, money, time_sec)
  values (p_nickname, p_money, p_time_sec)
  on conflict (nickname) do nothing;
  if found then
    return 'inserted';
  end if;

  update toast_scores
  set money = p_money,
      time_sec = p_time_sec,
      created_at = now()
  where nickname = p_nickname
    and (p_money > money or (p_money = money and p_time_sec < time_sec));
  if found then
    return 'updated';
  end if;
  return 'kept';
end;
$$;

-- "Automatically expose new tables"를 꺼 뒀다면 API에서 쓰도록 직접 열어 줘요 (읽기 + 등록 함수만)
grant select on public.toast_scores to anon, authenticated;
revoke insert, update, delete on public.toast_scores from anon, authenticated;
revoke execute on function public.submit_toast_score(text, int, numeric) from public;
grant execute on function public.submit_toast_score(text, int, numeric) to anon, authenticated;

-- API가 새 함수를 바로 알아보게
notify pgrst, 'reload schema';
