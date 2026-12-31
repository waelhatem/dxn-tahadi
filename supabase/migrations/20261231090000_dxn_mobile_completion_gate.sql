create table public.dxn_mobile_completion (
 id uuid primary key,
 owner_tag text not null,
 phase text not null check(phase in ('review','approved','sending','completed','uncertain','cancelled')),
 fingerprint text unique,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
alter table public.dxn_mobile_completion enable row level security;
revoke all on public.dxn_mobile_completion from public,anon,authenticated;
grant select,insert,update,delete on public.dxn_mobile_completion to service_role;
create index dxn_mobile_pending on public.dxn_mobile_completion(expires_at) where fingerprint is null;