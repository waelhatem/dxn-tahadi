alter table public.leadership_assessments add column preview_metrics jsonb;
create function public.compass_metrics(g text,actor uuid,leader boolean,assessment uuid,metrics jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare owner_login text; result jsonb;
begin
 if not exists(select from public.compass_gate where digest=encode(sha256(convert_to(g,'UTF8')),'hex')) or actor is null then raise exception 'denied'; end if;
 select u.login_no,a.preview_metrics into owner_login,result from public.leadership_assessments a join public.app_users u on a.user_id=u.id where a.id=assessment and a.submitted_at is not null;
 if owner_login is null or owner_login not like 'compass:%' or (owner_login<>'compass:'||actor and (not leader or metrics is not null)) then raise exception 'denied'; end if;
 if metrics is not null then
 result:=metrics||jsonb_build_object('asOf',now());
 update public.leadership_assessments set preview_metrics=result where id=assessment;
 end if;
 return coalesce(result,'{}'::jsonb);
end $$;
revoke all on function public.compass_metrics from public,authenticated;
grant execute on function public.compass_metrics to anon;