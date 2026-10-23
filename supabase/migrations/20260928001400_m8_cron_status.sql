-- M8: podgląd harmonogramu w panelu admina — zadania pg_cron (korki-*) i ostatnie odpowiedzi HTTP z pg_net.
-- Bez pg_cron / pg_net (testy PGlite) funkcje zwracają pustą listę.

create function public.app_cron_status()
returns table (jobname text, schedule text, active boolean, last_status text, last_run timestamptz, last_message text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    return;
  end if;
  return query
    select j.jobname::text, j.schedule::text, j.active, d.status::text, d.start_time, left(d.return_message::text, 200)
    from cron.job j
    left join lateral (
      select r.status, r.start_time, r.return_message
      from cron.job_run_details r
      where r.jobid = j.jobid
      order by r.start_time desc
      limit 1
    ) d on true
    where j.jobname like 'korki-%'
    order by j.jobname;
end;
$$;

-- Odpowiedzi endpointów /api/cron/* (pg_net trzyma je ok. 6 h).
create function public.app_cron_http_recent(p_limit integer default 10)
returns table (status_code integer, created timestamptz, error_msg text, content text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    return;
  end if;
  return query
    select r.status_code, r.created, r.error_msg, left(r.content, 200)
    from net._http_response r
    order by r.created desc
    limit least(greatest(p_limit, 1), 50);
end;
$$;

grant execute on function public.app_cron_status(), public.app_cron_http_recent(integer) to service_role;
