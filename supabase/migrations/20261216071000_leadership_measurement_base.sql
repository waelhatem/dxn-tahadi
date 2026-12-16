create or replace view public.leadership_measurement_base with (security_invoker=true) as
select u.id as user_id, coalesce(m.member_no,u.team_root_member_no) as member_no,
 b.watched as basic_watched,b.passed as basic_passed,b.score as basic_best_score_mean,
 p.watched as professional_watched,p.passed as professional_passed,p.score as professional_best_score_mean,
 w.attempts as watch_attempts,w.completed as completed_watch_attempts,
 t.completed as completed_training_steps,
 d.performance_month,d.personal_pv,d.personal_group_pv,d.total_group_pv,d.rank,d.captured_at,
 case when d.member_no is null then null else (select count(*) from public.dxn_monthly_performance c where c.performance_month=d.performance_month and c.sponsor_member_no=d.member_no and c.join_date>=d.performance_month and c.join_date<d.performance_month+interval '1 month') end as direct_new_members_in_snapshot
from public.app_users u left join public.members m on m.id=u.member_id
left join lateral (select count(*) filter(where watch_completed) watched,count(*) filter(where passed) passed,avg(best_score) filter(where passed or best_score>0) score from public.basic_training_progress where user_id=u.id having count(*)>0) b on true
left join lateral (select count(*) filter(where watch_completed) watched,count(*) filter(where passed) passed,avg(best_score) filter(where passed or best_score>0) score from public.professional_training_progress where user_id=u.id having count(*)>0) p on true
left join lateral (select count(*) attempts,count(*) filter(where completed) completed from public.training_watch_attempts where user_id=u.id having count(*)>0) w on true
left join lateral (select count(distinct step) filter(where status='completed') completed from public.ragwan_training_progress where trainee_member_id=m.id having count(*)>0) t on true
left join lateral (select * from public.dxn_monthly_performance where member_no=coalesce(m.member_no,u.team_root_member_no) order by performance_month desc limit 1) d on true
where u.active;
revoke all on public.leadership_measurement_base from public,anon,authenticated;
grant select on public.leadership_measurement_base to service_role;