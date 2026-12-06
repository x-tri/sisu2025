create table if not exists public.funnel_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  session_id text not null check (char_length(session_id) between 8 and 64),
  event text not null check (event in (
    'page_view','simulate','result_view','result_gap','result_pass','offer_click','lead_submit'
  )),
  path text not null check (char_length(path) <= 200),
  course_code int,
  position text check (position is null or char_length(position) <= 40),
  gap numeric,
  utm_source text check (utm_source is null or char_length(utm_source) <= 100),
  utm_medium text check (utm_medium is null or char_length(utm_medium) <= 100),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) <= 100)
);

create index if not exists funnel_events_created_at_idx on public.funnel_events (created_at);
create index if not exists funnel_events_event_idx on public.funnel_events (event);

alter table public.funnel_events enable row level security;
-- Sem policy para anon/authenticated: só o service_role (que ignora RLS) grava e lê.
revoke all on public.funnel_events from anon, authenticated;
revoke all on sequence public.funnel_events_id_seq from anon, authenticated;

comment on table public.funnel_events is
  'Eventos de funil first-party, sem IP, sem cookie, sem dado pessoal. session_id é um uuid aleatório de sessionStorage.';
