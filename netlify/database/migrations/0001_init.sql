-- Isobar: a team's weather. Every update becomes weather for one project; every day is kept for the year view.
CREATE TABLE teams (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  team_id INT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  UNIQUE (team_id, name)
);

-- One row per message a teammate drops in, with the weather the AI read from it.
CREATE TABLE updates (
  id SERIAL PRIMARY KEY,
  team_id INT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  project_id INT REFERENCES projects(id) ON DELETE SET NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  weather TEXT NOT NULL CHECK (weather IN ('sunny','cloudy','fog','rain','storm')),
  pressure INT NOT NULL CHECK (pressure BETWEEN 0 AND 100),
  summary TEXT NOT NULL,
  shipped TEXT,
  learned TEXT,
  ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX updates_team_time ON updates (team_id, created_at DESC);

-- The weather each project had on each day. This is what the year view reads.
CREATE TABLE project_days (
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  team_id INT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  weather TEXT NOT NULL CHECK (weather IN ('sunny','cloudy','fog','rain','storm')),
  pressure INT NOT NULL,
  note TEXT,
  shipped TEXT,
  learned TEXT,
  PRIMARY KEY (project_id, day)
);
CREATE INDEX project_days_team_day ON project_days (team_id, day);

-- The morning forecast, written once per team per day (can be refreshed).
CREATE TABLE forecasts (
  team_id INT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  headline TEXT NOT NULL,
  body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, day)
);

-- The year's climate report, cached so it is not rewritten on every visit.
CREATE TABLE climate_reports (
  team_id INT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  year INT NOT NULL,
  report JSONB NOT NULL,
  data_through DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, year)
);
