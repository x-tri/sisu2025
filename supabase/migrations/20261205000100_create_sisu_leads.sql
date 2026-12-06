create table if not exists public.sisu_leads (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  nome text check (nome is null or char_length(nome) <= 80),
  whatsapp text check (whatsapp is null or whatsapp ~ '^55[1-9][0-9]9[0-9]{8}$'),
  email text check (email is null or char_length(email) <= 254),
  course_code int,
  course_label text check (course_label is null or char_length(course_label) <= 200),
  gap numeric,
  consent_text text not null,
  consent_version text not null,
  consent_at timestamptz not null,
  utm_source text check (utm_source is null or char_length(utm_source) <= 100),
  utm_medium text check (utm_medium is null or char_length(utm_medium) <= 100),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) <= 100),
  source text not null default 'xtrisisu',
  revoked_at timestamptz,
  constraint sisu_leads_contact_chk check (whatsapp is not null or email is not null)
);

create unique index if not exists sisu_leads_whatsapp_course_uidx
  on public.sisu_leads (whatsapp, course_code)
  where whatsapp is not null and course_code is not null and revoked_at is null;
create unique index if not exists sisu_leads_email_course_uidx
  on public.sisu_leads (lower(email), course_code)
  where email is not null and course_code is not null and revoked_at is null;
create index if not exists sisu_leads_created_at_idx on public.sisu_leads (created_at);

alter table public.sisu_leads enable row level security;
revoke all on public.sisu_leads from anon, authenticated;

comment on table public.sisu_leads is
  'Contatos que consentiram receber avisos do SISU e ofertas da Plataforma XTRI. Retenção até 31/12/2027. Cancelamento: SAIR no WhatsApp, página /cancelar-avisos ou contato@xtri.online (revoked_at). Os índices únicos valem só para linhas ativas, então quem cancelou pode se recadastrar.';
