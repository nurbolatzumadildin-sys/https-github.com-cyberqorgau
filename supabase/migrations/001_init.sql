-- ─────────────────────────────────────────────────────────────────────────────
-- CyberQorgau — анонимная агрегированная статистика проверок.
--
-- Хранится ТОЛЬКО: время, вердикт, балл, категории угроз, число ответивших
-- источников. Никаких URL, доменов, IP-адресов и идентификаторов пользователей.
--
-- Доступ: Row Level Security включён и принудителен, политик для anon /
-- authenticated НЕТ — значит, через публичный ключ таблица недоступна ни на
-- чтение, ни на запись. Сервер CyberQorgau работает с service_role ключом
-- (он обходит RLS) и вызывает только INSERT и функцию get_scan_stats.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.scan_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  verdict     text        not null check (verdict in ('dangerous', 'suspicious', 'low', 'unverified')),
  risk_score  smallint    not null check (risk_score between 0 and 100),
  categories  text[]      not null default '{}'::text[]
              check (categories <@ array['phishing', 'malware', 'unwanted_software', 'malicious', 'suspicious_signs']::text[]),
  sources_ok  smallint    not null default 0 check (sources_ok between 0 and 3),
  local_only  boolean     not null default false
);

create index if not exists scan_events_created_at_idx on public.scan_events (created_at desc);

alter table public.scan_events enable row level security;
alter table public.scan_events force row level security;

revoke all on table public.scan_events from public;
revoke all on table public.scan_events from anon, authenticated;
grant select, insert on table public.scan_events to service_role;

-- Агрегаты для страницы статистики. p_days — окно для графика по дням (1–90).
create or replace function public.get_scan_stats(p_days integer default 14)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with params as (
    select greatest(1, least(coalesce(p_days, 14), 90)) as d
  ),
  bounds as (
    select ((now() at time zone 'utc')::date - (select d from params) + 1) as day0,
           (now() at time zone 'utc')::date as day1
  ),
  recent as (
    select verdict, (created_at at time zone 'utc')::date as day
    from public.scan_events
    where created_at >= ((select day0 from bounds)::timestamp at time zone 'utc')
  ),
  days as (
    select g::date as day
    from generate_series((select day0 from bounds), (select day1 from bounds), interval '1 day') as g
  )
  select jsonb_build_object(
    'total',      (select count(*) from public.scan_events),
    'dangerous',  (select count(*) from public.scan_events where verdict = 'dangerous'),
    'suspicious', (select count(*) from public.scan_events where verdict = 'suspicious'),
    'low',        (select count(*) from public.scan_events where verdict = 'low'),
    'unverified', (select count(*) from public.scan_events where verdict = 'unverified'),
    'daily', (
      select coalesce(jsonb_agg(t order by t.day), '[]'::jsonb)
      from (
        select to_char(days.day, 'YYYY-MM-DD') as day,
               count(r.verdict) filter (where r.verdict = 'dangerous')  as dangerous,
               count(r.verdict) filter (where r.verdict = 'suspicious') as suspicious,
               count(r.verdict) filter (where r.verdict = 'low')        as low,
               count(r.verdict) filter (where r.verdict = 'unverified') as unverified
        from days
        left join recent r on r.day = days.day
        group by days.day
      ) t
    ),
    'categories', (
      select coalesce(jsonb_object_agg(c, n), '{}'::jsonb)
      from (
        select unnest(categories) as c, count(*) as n
        from public.scan_events
        group by 1
      ) x
    )
  );
$$;

revoke all on function public.get_scan_stats(integer) from public;
revoke all on function public.get_scan_stats(integer) from anon, authenticated;
grant execute on function public.get_scan_stats(integer) to service_role;

-- Необязательно: хранить события не дольше 400 дней (требуется расширение pg_cron).
-- select cron.schedule('cq-retention', '17 3 * * *',
--   $$delete from public.scan_events where created_at < now() - interval '400 days'$$);
