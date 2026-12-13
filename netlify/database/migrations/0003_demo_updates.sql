-- Demo team: remove the build test post, and add a realistic last week of updates (all made up, labelled demo in the app).
DELETE FROM updates WHERE team_id = (SELECT id FROM teams WHERE slug = 'demo') AND author = 'Test';
DELETE FROM forecasts WHERE team_id = (SELECT id FROM teams WHERE slug = 'demo');

INSERT INTO updates (team_id, project_id, author, body, weather, pressure, summary, shipped, learned, created_at)
SELECT t.id, p.id, v.author, v.body, v.weather, v.pressure, v.summary, v.shipped, v.learned, v.at::timestamptz
FROM teams t
JOIN (VALUES
  ('Mobile app', 'Dami',   'Offline mode is out on both stores. Reviews look good so far.', 'sunny', 12, 'Offline mode out on both stores, clear skies.', 'Offline mode', NULL, '2026-12-04 16:20+01'),
  ('Support',    'Kemi',   'Queue is down to 9 open tickets, lowest this quarter.', 'sunny', 15, 'Support queue at its lowest this quarter.', NULL, NULL, '2026-12-07 10:05+01'),
  ('Website',    'Tobi',   'Planning the January pricing test, nothing shipping this week.', 'cloudy', 36, 'Quiet planning week, steady cloud.', NULL, NULL, '2026-12-08 09:40+01'),
  ('Checkout',   'Ade',    'Black Friday load issues are fixed. We now load-test before every sale day.', 'sunny', 18, 'Sale-day storm has cleared on Checkout.', NULL, 'Load-test checkout before every sale day, not after the first one.', '2026-12-09 11:15+01'),
  ('Mobile app', 'Dami',   'Two crash bugs on older Android phones. Slow going, fixes in review.', 'rain', 66, 'Showers on Mobile: two Android crash bugs open.', NULL, NULL, '2026-12-10 14:30+01'),
  ('Website',    'Tobi',   'Waiting on legal to approve the new cookie banner text.', 'fog', 52, 'Fog over Website while legal reviews the banner.', NULL, NULL, '2026-12-10 17:05+01'),
  ('Mobile app', 'Zainab', 'One of the two crash fixes is merged. The other still needs a test device.', 'rain', 62, 'Showers easing on Mobile, one crash fix merged.', NULL, NULL, '2026-12-11 12:10+01'),
  ('Support',    'Kemi',   'All good, holiday cover plan is done and shared.', 'sunny', 14, 'Clear skies on Support, holiday cover set.', NULL, NULL, '2026-12-11 16:45+01')
) AS v(project, author, body, weather, pressure, summary, shipped, learned, at) ON TRUE
JOIN projects p ON p.team_id = t.id AND p.name = v.project
WHERE t.slug = 'demo';

-- Keep the day rows in step with those updates.
UPDATE project_days d SET weather = 'fog', pressure = 52, note = 'Fog over Website while legal reviews the banner.'
FROM projects p WHERE d.project_id = p.id AND p.name = 'Website' AND d.day = '2026-12-10' AND d.team_id = (SELECT id FROM teams WHERE slug = 'demo');
UPDATE project_days d SET weather = 'cloudy', pressure = 44, note = 'Still waiting on legal, a little clearer.'
FROM projects p WHERE d.project_id = p.id AND p.name = 'Website' AND d.day = '2026-12-11' AND d.team_id = (SELECT id FROM teams WHERE slug = 'demo');
UPDATE project_days d SET weather = 'rain', pressure = 62, note = 'Showers easing on Mobile, one crash fix merged.'
FROM projects p WHERE d.project_id = p.id AND p.name = 'Mobile app' AND d.day = '2026-12-11' AND d.team_id = (SELECT id FROM teams WHERE slug = 'demo');
UPDATE project_days d SET weather = 'sunny', pressure = 14, note = 'Clear skies on Support, holiday cover set.'
FROM projects p WHERE d.project_id = p.id AND p.name = 'Support' AND d.day = '2026-12-11' AND d.team_id = (SELECT id FROM teams WHERE slug = 'demo');
-- Remove the test reading I posted while building (13 Dec), so Checkout is not stormy for no reason.
DELETE FROM project_days WHERE day = '2026-12-13' AND team_id = (SELECT id FROM teams WHERE slug = 'demo');
DELETE FROM climate_reports WHERE team_id = (SELECT id FROM teams WHERE slug = 'demo');
