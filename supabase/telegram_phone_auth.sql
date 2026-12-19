-- quiz.dev: Telegram orqali ro'yxatdan o'tish va kirish (telefon raqam + botga kontakt ulashish).
-- Supabase -> SQL Editor -> New query -> shu matnni to'liq qo'ying -> Run.
-- Qayta ishga tushirsa ham xato bermaydi. Eski jadval va ma'lumotlar o'chmaydi.

-- 1) Foydalanuvchilar: Telegram hisobi va botda tasdiqlangan telefon raqam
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
alter table public.telegram_users add column if not exists phone text;
create index if not exists telegram_users_username on public.telegram_users (username);
create index if not exists telegram_users_phone on public.telegram_users (phone);

-- Bitta raqam faqat bitta Telegram hisobida bo'ladi (agar eski ma'lumotda takror bo'lsa, o'tkazib yuboriladi)
do $$
begin
    create unique index if not exists telegram_users_phone_unique on public.telegram_users (phone) where phone is not null;
exception when others then
    raise notice 'telegram_users_phone_unique yaratilmadi (takror raqamlar bor): %', sqlerrm;
end $$;

alter table public.telegram_users enable row level security;
revoke all on public.telegram_users from anon, authenticated;
grant select, insert, update on public.telegram_users to service_role;

-- 2) Kirish so'rovlari (sessiyalar): sayt har "Kodni olish" bosilganda bitta qator ochadi
create table if not exists public.tg_auth_sessions (
    id              text primary key,        -- tasodifiy, botga havolada ketadi
    phone           text not null,           -- saytda yozilgan raqam (faqat raqamlar)
    state           text not null default 'waiting_start',
        -- waiting_start | waiting_contact | checking | code_sent | verified | mismatch | send_failed
    chat_id         bigint,                  -- bot shu so'rovni qaysi Telegram chatga bog'laganini yozadi
    code_hash       text,
    code_expires_at timestamptz,
    code_sent_at    timestamptz,
    code_count      int not null default 0,
    attempts        int not null default 0,
    ip_hash         text,
    created_at      timestamptz not null default now(),
    expires_at      timestamptz not null
);
create index if not exists tg_auth_sessions_phone on public.tg_auth_sessions (phone, created_at desc);
create index if not exists tg_auth_sessions_chat on public.tg_auth_sessions (chat_id, created_at desc);
create index if not exists tg_auth_sessions_ip on public.tg_auth_sessions (ip_hash, created_at desc);

alter table public.tg_auth_sessions enable row level security;
revoke all on public.tg_auth_sessions from anon, authenticated;
grant select, insert, update, delete on public.tg_auth_sessions to service_role;

-- 3) Yangi so'rov ochish. Chegaralar: bir raqamga 15 soniyada 1 marta va soatiga 8 ta,
--    bir qurilma (IP) uchun soatiga 30 ta. So'rov 10 daqiqa amal qiladi.
create or replace function public.tg_session_create(p_id text, p_phone text, p_ip text)
returns text language plpgsql set search_path = public as $$
begin
    delete from tg_auth_sessions where created_at < now() - interval '1 day';

    if exists (select 1 from tg_auth_sessions where phone = p_phone and created_at > now() - interval '15 seconds') then
        return 'wait';
    end if;
    if (select count(*) from tg_auth_sessions where phone = p_phone and created_at > now() - interval '1 hour') >= 8 then
        return 'limit';
    end if;
    if p_ip is not null
       and (select count(*) from tg_auth_sessions where ip_hash = p_ip and created_at > now() - interval '1 hour') >= 30 then
        return 'limit';
    end if;

    insert into tg_auth_sessions (id, phone, ip_hash, expires_at)
    values (p_id, p_phone, p_ip, now() + interval '10 minutes');
    return 'ok';
end $$;

-- 4) Kod yozish: 45 soniyada 1 marta, bir so'rovga ko'pi bilan 5 ta. Kod 5 daqiqa amal qiladi.
create or replace function public.tg_session_issue_code(p_id text, p_chat_id bigint, p_hash text)
returns jsonb language plpgsql set search_path = public as $$
declare s public.tg_auth_sessions;
begin
    select * into s from tg_auth_sessions where id = p_id for update;
    if not found or s.expires_at < now() or s.state = 'verified' then
        return jsonb_build_object('r', 'expired');
    end if;
    if s.chat_id is not null and s.chat_id <> p_chat_id then
        return jsonb_build_object('r', 'denied');
    end if;
    if s.code_sent_at is not null and s.code_sent_at > now() - interval '45 seconds' then
        return jsonb_build_object(
            'r', 'wait',
            'wait', ceil(extract(epoch from (s.code_sent_at + interval '45 seconds' - now())))::int
        );
    end if;
    if s.code_count >= 5 then
        return jsonb_build_object('r', 'limit');
    end if;

    update tg_auth_sessions
       set chat_id = p_chat_id,
           code_hash = p_hash,
           code_expires_at = now() + interval '5 minutes',
           code_sent_at = now(),
           code_count = code_count + 1,
           attempts = 0,
           state = 'code_sent',
           expires_at = greatest(expires_at, now() + interval '6 minutes')
     where id = p_id;
    return jsonb_build_object('r', 'ok');
end $$;

-- 5) Kodni tekshirish: ko'pi bilan 5 urinish, to'g'ri kod faqat bir marta ishlaydi
create or replace function public.tg_session_check_code(p_id text, p_hash text)
returns jsonb language plpgsql set search_path = public as $$
declare s public.tg_auth_sessions;
begin
    select * into s from tg_auth_sessions where id = p_id for update;
    if not found
       or s.state <> 'code_sent'
       or s.code_hash is null
       or s.code_expires_at < now()
       or s.attempts >= 5 then
        return jsonb_build_object('r', 'expired');
    end if;

    if s.code_hash = p_hash then
        update tg_auth_sessions set state = 'verified', code_hash = null where id = p_id;
        return jsonb_build_object('r', 'ok');
    end if;

    update tg_auth_sessions set attempts = attempts + 1 where id = p_id;
    return jsonb_build_object('r', 'bad', 'left', greatest(0, 4 - s.attempts));
end $$;

revoke all on function public.tg_session_create(text, text, text) from public, anon, authenticated;
revoke all on function public.tg_session_issue_code(text, bigint, text) from public, anon, authenticated;
revoke all on function public.tg_session_check_code(text, text) from public, anon, authenticated;
grant execute on function public.tg_session_create(text, text, text) to service_role;
grant execute on function public.tg_session_issue_code(text, bigint, text) to service_role;
grant execute on function public.tg_session_check_code(text, text) to service_role;
