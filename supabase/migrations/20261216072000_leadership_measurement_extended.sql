create or replace view public.leadership_measurement_extended with (security_invoker=true) as
select b.*, f.watched as financial_watched,f.passed as financial_passed,f.score as financial_best_score_mean,
 g.completed as recorded_lessons_completed,g.mean_watch_percent as recorded_lessons_mean_watch_percent,
 h.personal_pv as previous_month_personal_pv,h.personal_group_pv as previous_month_personal_group_pv,
 b.personal_pv-h.personal_pv as personal_pv_change,b.personal_group_pv-h.personal_group_pv as personal_group_pv_change
from public.leadership_measurement_base b
join public.app_users u on u.id=b.user_id
left join lateral (select count(*) filter(where watch_completed) watched,count(*) filter(where passed) passed,avg(best_score) filter(where passed or best_score>0) score from public.advanced_financial_progress where user_id=b.user_id having count(*)>0) f on true
left join lateral (select count(distinct lesson_id) filter(where completed) completed,avg(watch_percent) mean_watch_percent from public.training_progress where member_id=u.member_id having count(*)>0) g on true
left join public.dxn_monthly_performance h on h.member_no=b.member_no and h.performance_month=(b.performance_month-interval '1 month')::date;
revoke all on public.leadership_measurement_extended from public,anon,authenticated;
grant select on public.leadership_measurement_extended to service_role;