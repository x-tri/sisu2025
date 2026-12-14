-- Push notifications for the iOS app (APNs direct).
-- One row per device token. No account, no scores, no funnel session id: only the token,
-- the APNs environment, the courses the student follows and the general-alerts opt-in.
create table if not exists public.push_devices (
  token text primary key check (token ~ '^[0-9a-f]{64,200}$'),
  environment text not null check (environment in ('sandbox', 'production')),
  courses int[] not null default '{}' check (cardinality(courses) <= 30),
  general boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_devices_courses_idx on public.push_devices using gin (courses);
create index if not exists push_devices_general_idx on public.push_devices (general) where general;

-- Last ampla concorrência cut score announced per course, so each change is announced once.
create table if not exists public.push_course_cuts (
  course_code int primary key,
  year int not null,
  cut_score numeric not null,
  updated_at timestamptz not null default now()
);

alter table public.push_devices enable row level security;
alter table public.push_course_cuts enable row level security;
-- No policy for anon/authenticated: only service_role (which bypasses RLS) reads and writes.
revoke all on public.push_devices from anon, authenticated;
revoke all on public.push_course_cuts from anon, authenticated;

comment on table public.push_devices is
  'Tokens APNs do app iOS. Sem conta, sem notas, sem session_id de funil: só token, ambiente, cursos acompanhados e opt-in de avisos gerais.';
comment on table public.push_course_cuts is
  'Última nota de corte (ampla, modalidade 41) avisada por curso, para cada mudança gerar um aviso só.';
