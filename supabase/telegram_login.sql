-- quiz.dev: Telegram orqali kirish.
-- Supabase -> SQL Editor -> New query -> shu matnni qo'ying -> Run.
-- Qayta ishga tushirsa ham xato bermaydi.

create table if not exists public.telegram_users (
    chat_id      bigint primary key,
    username     text,
    first_name   text,
    last_name    text,
    email        text unique,           -- hisob uchun ichki (tasodifiy) manzil
    code_hash    text,
    expires_at   timestamptz,
    attempts     int not null default 0,
    sent_at      timestamptz,
    window_start timestamptz,
    window_count int not null default 0
);

create index if not exists telegram_users_username on public.telegram_users (username);

-- Jadvalni faqat server (service_role) o'qiydi va yozadi
alter table public.telegram_users enable row level security;
revoke all on public.telegram_users from anon, authenticated;
grant select, insert, update on public.telegram_users to service_role;

-- Yangi kod yozish: 60 soniyada 1 marta, 1 soatda ko'pi bilan 5 marta
create or replace function public.tg_issue_code(p_chat_id bigint, p_hash text)
returns text language plpgsql set search_path = public as $$
declare r public.telegram_users;
begin
    select * into r from telegram_users where chat_id = p_chat_id for update;
    if not found then return 'missing'; end if;
    if r.sent_at > now() - interval '60 seconds' then return 'wait'; end if;
    if r.window_start is null or r.window_start < now() - interval '1 hour' then
        r.window_start := now();
        r.window_count := 0;
    end if;
    if r.window_count >= 5 then return 'limit'; end if;
    update telegram_users
       set code_hash = p_hash, expires_at = now() + interval '5 minutes', attempts = 0,
           sent_at = now(), window_start = r.window_start, window_count = r.window_count + 1
     where chat_id = p_chat_id;
    return 'ok';
end $$;

-- Kodni tekshirish: ko'pi bilan 5 urinish, to'g'ri kod bir marta ishlaydi
create or replace function public.tg_check_code(p_chat_id bigint, p_hash text)
returns boolean language plpgsql set search_path = public as $$
begin
    update telegram_users set attempts = attempts + 1
     where chat_id = p_chat_id and code_hash is not null and expires_at > now() and attempts < 5;
    if not found then return false; end if;
    update telegram_users set code_hash = null where chat_id = p_chat_id and code_hash = p_hash;
    return found;
end $$;

revoke all on function public.tg_issue_code(bigint, text) from public, anon, authenticated;
revoke all on function public.tg_check_code(bigint, text) from public, anon, authenticated;
grant execute on function public.tg_issue_code(bigint, text) to service_role;
grant execute on function public.tg_check_code(bigint, text) to service_role;
