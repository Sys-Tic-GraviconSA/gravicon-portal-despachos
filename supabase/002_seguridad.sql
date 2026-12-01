-- Seguridad del portal (correr después de 001_portal_usuarios.sql).

-- Límite de intentos compartido entre instancias (Vercel): login, códigos OTP, cambio de contraseña.
-- La clave llega ya cifrada (sha256) desde el servidor: aquí no se guardan correos ni IP en claro.
create table if not exists public.portal_intentos (
  clave text not null,
  en    timestamptz not null default now()
);
create index if not exists portal_intentos_clave_en_idx on public.portal_intentos (clave, en);
alter table public.portal_intentos enable row level security;
revoke all on public.portal_intentos from anon, authenticated;

-- Registra un intento y dice si la clave pasó de p_max intentos en la ventana. Limpia lo viejo.
create or replace function public.portal_intento(p_clave text, p_max int, p_ventana_seg int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.portal_intentos where en < now() - interval '1 day';
  insert into public.portal_intentos (clave) values (p_clave);
  select count(*) into n from public.portal_intentos
    where clave = p_clave and en > now() - make_interval(secs => p_ventana_seg);
  return n > p_max;
end;
$$;

create or replace function public.portal_limpiar_intentos(p_clave text)
returns void
language sql security definer set search_path = '' as $$
  delete from public.portal_intentos where clave = p_clave;
$$;

revoke all on function public.portal_intento(text, int, int) from public, anon, authenticated;
revoke all on function public.portal_limpiar_intentos(text) from public, anon, authenticated;
grant execute on function public.portal_intento(text, int, int) to service_role;
grant execute on function public.portal_limpiar_intentos(text) to service_role;

-- Sesiones: una cookie emitida antes de esta hora ya no sirve (cambio de contraseña o cuenta desactivada).
alter table public.portal_usuarios add column if not exists sesiones_desde timestamptz not null default now();

notify pgrst, 'reload schema';
