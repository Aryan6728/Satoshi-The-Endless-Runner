alter table runner_scores add column if not exists verified boolean not null default false;
alter table runner_scores add column if not exists wallet text not null default '';

create table if not exists runner_weeks (
  week_start text not null,
  player_key text not null,
  name text not null,
  score integer not null,
  updated_at timestamptz not null default now(),
  primary key (week_start, player_key)
);

create table if not exists runner_claims (
  week_start text primary key,
  player_key text not null,
  wallet text not null,
  amount text not null,
  tx_hash text not null,
  claimed_at timestamptz not null default now()
);
