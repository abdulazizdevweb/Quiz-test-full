-- quiz.dev: natijalar tarixi jadvali.
-- Supabase -> SQL Editor -> New query -> shu matnni qo'ying -> Run.
-- Qayta ishga tushirsa ham xato bermaydi.

create table if not exists public.quiz_results (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    subject    text not null check (char_length(subject) <= 30),
    score      int  not null check (score >= 0),
    total      int  not null check (total between 1 and 100 and score <= total),
    percent    int  not null check (percent between 0 and 100),
    seconds    numeric not null check (seconds >= 0),
    details    jsonb check (pg_column_size(details) <= 8000),
    created_at timestamptz not null default now()
);

create index if not exists quiz_results_user_date
    on public.quiz_results (user_id, created_at desc);

-- Har bir foydalanuvchi faqat o'z natijalarini ko'radi, qo'shadi va o'chiradi
alter table public.quiz_results enable row level security;

revoke all on public.quiz_results from anon, authenticated;
grant select, insert, delete on public.quiz_results to authenticated;

drop policy if exists "own results: select" on public.quiz_results;
create policy "own results: select" on public.quiz_results
    for select to authenticated using (auth.uid() = user_id);

drop policy if exists "own results: insert" on public.quiz_results;
create policy "own results: insert" on public.quiz_results
    for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "own results: delete" on public.quiz_results;
create policy "own results: delete" on public.quiz_results
    for delete to authenticated using (auth.uid() = user_id);
