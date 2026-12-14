-- Push for the Android app (FCM), next to the iOS app (APNs).
-- A device now has a platform. Existing rows and the iOS app 1.1, which sends no platform,
-- stay 'ios'. FCM tokens are case-sensitive text with ':' '-' '_', so the token check
-- depends on the platform. Android rows always use environment 'production'.
alter table public.push_devices
  add column if not exists platform text not null default 'ios' check (platform in ('ios', 'android'));

alter table public.push_devices drop constraint if exists push_devices_token_check;
alter table public.push_devices add constraint push_devices_token_check check (
  (platform = 'ios' and token ~ '^[0-9a-f]{64,200}$') or
  (platform = 'android' and token ~ '^[A-Za-z0-9_:-]{100,1024}$')
);

comment on table public.push_devices is
  'Tokens de push dos apps (APNs no iOS, FCM no Android). Sem conta, sem notas, sem session_id de funil: só token, plataforma, ambiente, cursos acompanhados e opt-in de avisos gerais.';
