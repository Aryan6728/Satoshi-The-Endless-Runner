create table if not exists runner_scores (
  player_key text primary key,
  name text not null,
  score integer not null,
  meters integer not null,
  level_name text not null,
  updated_at timestamptz not null default now()
);

create index if not exists runner_scores_score_idx on runner_scores (score desc, updated_at asc);
