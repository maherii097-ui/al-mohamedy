# Al Mohamedy: deploy (Render + Neon + GitHub). Do NOT run until the owner says to.
1. GitHub: new repo, push this folder (server/data, .env, node_modules are git-ignored).
2. Neon (free Postgres): create project, copy the connection string.
3. Render: New Web Service from the repo. Build: npm install. Start: npm start. Env: DATABASE_URL = Neon string.
4. Open /admin/ and create the first manager account (no default password).
Local: npm install && npm start  (data in server/data/db.json)
Free Render sleeps after 15 min idle (about 1 min to wake). All data and images live in Postgres.
