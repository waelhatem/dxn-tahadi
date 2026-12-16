begin;
create table if not exists public.leadership_questions (
 version integer not null, question_no integer not null check(question_no between 1 and 72),
 axis_no integer not null check(axis_no between 1 and 12),
 question_text text not null check(length(trim(question_text))>0),
 primary key(version,question_no),
 check(axis_no=(question_no-1)/6+1)
);
create table if not exists public.leadership_assessments (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.app_users(id),
 version integer not null, created_at timestamptz not null default now(), submitted_at timestamptz,
 unique(id,version)
);
create table if not exists public.leadership_answers (
 assessment_id uuid not null, version integer not null, question_no integer not null,
 score smallint not null check(score between 1 and 5),
 primary key(assessment_id,question_no),
 foreign key(assessment_id,version) references public.leadership_assessments(id,version),
 foreign key(version,question_no) references public.leadership_questions(version,question_no)
);
alter table public.leadership_questions enable row level security;
alter table public.leadership_assessments enable row level security;
alter table public.leadership_answers enable row level security;
revoke all on public.leadership_questions,public.leadership_assessments,public.leadership_answers from public,anon,authenticated;
create or replace view public.leadership_axis_scores with (security_invoker=true) as
select a.id assessment_id,a.user_id,q.axis_no,count(*) answered,
 case when count(*)=6 then round((sum(r.score)-6)*100.0/24,2) end axis_score
from public.leadership_assessments a join public.leadership_answers r on r.assessment_id=a.id and r.version=a.version
join public.leadership_questions q on q.version=r.version and q.question_no=r.question_no
where a.submitted_at is not null and (select count(*) from public.leadership_answers x where x.assessment_id=a.id)=72
group by a.id,a.user_id,q.axis_no;
revoke all on public.leadership_axis_scores from public,anon,authenticated;
grant select on public.leadership_axis_scores to service_role;
commit;