-- Ile pytań do asystenta zostało w sesji, bez naliczania.
-- Okno asystenta odświeża licznik przy otwarciu, więc pokazuje stan z serwera, a nie z przeglądarki.
-- Bez oznaczenia STABLE: takie funkcje API wywołuje w transakcji tylko do odczytu,
-- a kontrola limitu zapisów przed żądaniem (check_write_rate_limit) musi móc zapisać licznik.
create function public.assistant_remaining(p_session uuid)
returns int
language sql security definer set search_path = ''
as $$
  select greatest(0, 3
    - (select count(*)::int from private.assistant_usage where session_id = p_session)
    - coalesce((select expired_count from private.assistant_session_counts where session_id = p_session), 0));
$$;

revoke execute on function public.assistant_remaining(uuid) from public, anon, authenticated;
grant execute on function public.assistant_remaining(uuid) to service_role;
