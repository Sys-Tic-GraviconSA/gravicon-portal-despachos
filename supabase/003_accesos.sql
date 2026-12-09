-- Registro de accesos del portal (correr después de 002_seguridad.sql).
-- Guarda quién entra, desde qué IP y cuándo, los intentos fallidos y lo que hace el administrador.
-- Solo el servidor del portal lo lee y escribe (llave de servicio): RLS activo y sin políticas.
-- Se borra solo lo que tenga más de 365 días (Ley 1581 de 2012: no guardar datos personales más de lo necesario).

create table if not exists public.portal_accesos (
  id        bigint generated always as identity primary key,
  en        timestamptz not null default now(),
  usuario   uuid references public.portal_usuarios (id) on delete cascade,
  evento    text not null check (evento in
              ('entrada', 'fallido', 'codigo_fallido', 'salida', 'uso', 'limite', 'clave_cambiada', 'admin')),
  ip        text check (length(ip) <= 64),
  pais      text check (length(pais) <= 8),
  ciudad    text check (length(ciudad) <= 80),
  navegador text check (length(navegador) <= 300),
  detalle   text check (length(detalle) <= 300)
);
create index if not exists portal_accesos_usuario_en_idx on public.portal_accesos (usuario, en desc);
create index if not exists portal_accesos_en_idx on public.portal_accesos (en desc);
create index if not exists portal_accesos_ip_en_idx on public.portal_accesos (ip, en desc);

alter table public.portal_accesos enable row level security;
revoke all on public.portal_accesos from anon, authenticated;

-- Resumen por cuenta para el panel del administrador. Además borra lo que tenga más de un año.
create or replace function public.portal_resumen_accesos()
returns table (
  usuario uuid, ultimo timestamptz, ultima_ip text, ultima_ciudad text, ultimo_pais text,
  entrada_anterior timestamptz, ip_anterior text,
  entradas_30d int, dias_activos_30d int, ips_30d int, fallidos_24h int, primera timestamptz
)
language sql security definer set search_path = '' as $$
  with _ as (delete from public.portal_accesos where en < now() - interval '365 days'),
  act as (
    select a.usuario, a.en, a.ip, a.ciudad, a.pais, a.evento from public.portal_accesos a
    where a.usuario is not null and a.evento in ('entrada', 'uso')
  ),
  ult as (
    select distinct on (act.usuario) act.usuario, act.en, act.ip, act.ciudad, act.pais
    from act order by act.usuario, act.en desc
  ),
  ent as (
    select e.usuario, e.en, e.ip, row_number() over (partition by e.usuario order by e.en desc) as n
    from public.portal_accesos e where e.usuario is not null and e.evento = 'entrada'
  )
  select
    u.id,
    ult.en, ult.ip, ult.ciudad, ult.pais,
    (select ent.en from ent where ent.usuario = u.id and ent.n = 2),
    (select ent.ip from ent where ent.usuario = u.id and ent.n = 2),
    (select count(*)::int from act where act.usuario = u.id and act.evento = 'entrada' and act.en > now() - interval '30 days'),
    (select count(distinct (act.en at time zone 'America/Bogota')::date)::int from act
       where act.usuario = u.id and act.en > now() - interval '30 days'),
    (select count(distinct act.ip)::int from act where act.usuario = u.id and act.en > now() - interval '30 days'),
    (select count(*)::int from public.portal_accesos f
       where f.usuario = u.id and f.evento in ('fallido', 'codigo_fallido') and f.en > now() - interval '24 hours'),
    (select min(act.en) from act where act.usuario = u.id)
  from public.portal_usuarios u
  left join ult on ult.usuario = u.id;
$$;

revoke all on function public.portal_resumen_accesos() from public, anon, authenticated;
grant execute on function public.portal_resumen_accesos() to service_role;

notify pgrst, 'reload schema';
