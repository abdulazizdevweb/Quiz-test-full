-- quiz.dev: Telegram orqali TELEFON RAQAM bilan kirish.
-- Avval telegram_login.sql ishga tushirilgan bo'lishi kerak.
-- Supabase -> SQL Editor -> New query -> shu matnni qo'ying -> Run.
-- Qayta ishga tushirsa ham xato bermaydi.

-- Foydalanuvchi botga o'z kontaktini ulashganda tasdiqlangan raqam shu yerga yoziladi
alter table public.telegram_users add column if not exists phone text;
create index if not exists telegram_users_phone on public.telegram_users (phone);

-- Saytda telefon yozilganda ochiladigan "kutayotgan so'rov"
create table if not exists public.telegram_phone_requests (
    phone        text primary key,       -- faqat raqamlar, masalan 998901234567
    expires_at   timestamptz not null,
    sent_at      timestamptz not null default now(),
    window_start timestamptz,
    window_count int not null default 0
);

alter table public.telegram_phone_requests enable row level security;
revoke all on public.telegram_phone_requests from anon, authenticated;
grant select, insert, update, delete on public.telegram_phone_requests to service_role;

-- So'rov ochish: 30 soniyada 1 marta, 1 soatda ko'pi bilan 10 marta. So'rov 10 daqiqa amal qiladi.
create or replace function public.tg_phone_request(p_phone text)
returns text language plpgsql set search_path = public as $$
declare r public.telegram_phone_requests;
begin
    delete from telegram_phone_requests where expires_at < now() - interval '1 day' and phone <> p_phone;

    select * into r from telegram_phone_requests where phone = p_phone for update;
    if not found then
        insert into telegram_phone_requests (phone, expires_at, sent_at, window_start, window_count)
        values (p_phone, now() + interval '10 minutes', now(), now(), 1);
        return 'ok';
    end if;

    if r.sent_at > now() - interval '30 seconds' then return 'wait'; end if;
    if r.window_start is null or r.window_start < now() - interval '1 hour' then
        r.window_start := now();
        r.window_count := 0;
    end if;
    if r.window_count >= 10 then return 'limit'; end if;

    update telegram_phone_requests
       set expires_at = now() + interval '10 minutes', sent_at = now(),
           window_start = r.window_start, window_count = r.window_count + 1
     where phone = p_phone;
    return 'ok';
end $$;

revoke all on function public.tg_phone_request(text) from public, anon, authenticated;
grant execute on function public.tg_phone_request(text) to service_role;
