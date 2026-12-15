# Browser walkthroughs

End-to-end checks of the app's web build, driven in a headless Chromium browser (Edge by default) with real mouse
input. They sign in as the sample accounts, so run them only against a development database with the synthetic
sample data, never a real school's.

| Script | Wave | What it walks through |
|---|---|---|
| `teacher.mjs` | M1 | Tablet and phone: sign in, Today, roster, logging offline and syncing, learner page, a concern |
| `kid.mjs` | M2 | Kid mode: PIN, check-ins, goal, our group, idle lock, wrong PIN, end |
| `devices.mjs` | M3 | Photo to the portfolio, device registration, wiping a lost tablet |
| `family.mjs` | M4 | Family home, Filipino, calendar, the form read-to-end gate, a privacy request with step-up |
| `roles.mjs` | M5 | Safety flag and Acknowledge now, concerns, caseload, school counts; a teacher sees none |
| `more.mjs` | M6 | Class note, portfolio, More, notifications, account, conferences |
| `security.mjs` | #33 #39 #25 | Forgot password; profile save; 2-step with an authenticator app (codes computed like an authenticator app); backup codes; signing in with a code and with a backup code; a used one refused; Trust this device (no code next time); new codes; daily logging reminder; 2-step off. Always puts the teacher back as it was (2-step off, no new trusted device, reminder unchanged) |
| `display.mjs` | #25 | Language · Wika (Filipino beside English in the observation choices); dark theme (the header and the screen underneath too), text size 130%, reduce motion; kept after a restart; puts them back |
| `a11y.mjs` | all | axe-core's WCAG 2.1 A/AA rules on 19 screens; `a11y.mjs dark` again with the phone in dark mode (staff, family and Kid mode): labels, contrast, roles. A screen reader on a real device is still the final check |

## Running

```
cd backend && npm run prisma:seed:binder && npm run dev   # API on :4000 with the sample data
cd mobile/binder && npx expo start --web                 # app on :8081 (restart it after code changes)
cd mobile/binder && npm run e2e                           # all of them, or: node e2e/kid.mjs
```

Each prints a PASS or FAIL line per check, ends with `all checks passed` or how many failed, and exits non-zero
on a failure. Screenshots go to `e2e/shots/` (not committed).

Settings: `E2E_APP` (default `http://localhost:8081`; use another port with `npx expo start --web --port 8082` if 8081 is taken), `E2E_API` (default: `EXPO_PUBLIC_API_URL` from `.env`, the server the app talks to, else `http://localhost:4000`), `E2E_BROWSER`
(path to a Chromium-based browser; default Edge on Windows). Each run starts its own browser profile on a free port.

## They change the data

The walkthroughs add synthetic records: observations, a class note, a concern with its safety flag, a conference
time, an uploaded photo, check-ins. Some steps run out on a re-run:

- `kid.mjs`: a learner can only check in a few times a day ("You've checked in a lot today"), and rates their goal
  once a week. Re-run the next day, or reset them in the development database (`npx prisma db execute --stdin` in
  `backend`):

  ```sql
  UPDATE binder_goals SET feeling = NULL, next_step = NULL, rated_at = NULL WHERE week_of >= CURDATE() - INTERVAL 7 DAY;
  DELETE FROM binder_checkins WHERE created_at >= UTC_TIMESTAMP() - INTERVAL 2 DAY;
  ```
- `family.mjs`: the form gate needs a form waiting to be signed. When none is left it prints `SKIP`; send one from the
  web (MLCAT & consent) to test it again.
