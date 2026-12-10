# The Agent Awards

A ballot for a live audience. People vote on their phones; an agent can cast the
same ballot over [WebMCP](https://webmachinelearning.github.io/webmcp/), through
CopilotKit frontend tools marked `webmcp: true`. A presenter view at `/admin`
shows the QR code and an on-page analyst agent that draws the results.

Live at [taa.copilotkit.ai](https://taa.copilotkit.ai). A push to `main` deploys
to Railway.

## The admin page

`/admin` is the presenter's console: the big screen with the QR code and the
analyst agent that draws the results. Sign in with a `copilotkit.ai` Google
account (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) or with `ADMIN_PASSWORD`;
each is on while its variables are set. Only the signed-in admin can run the agent or read the results; the ballot stays open.

## Run it

```bash
npm install
cp .env.example .env.local   # add a model key for the analyst agent
npm run dev
```

- `/` is the ballot.
- `/stage` is the presenter view.
- `POST /api/admin/reset` with header `x-admin-token: $ADMIN_TOKEN` clears the votes.

## Where things are

- `src/lib/categories.ts`: the categories and nominees.
- `src/app/page.tsx`: the ballot and its four WebMCP tools.
- `src/app/stage/`: the presenter view and its generative UI catalog.
- `src/lib/store.ts` and `src/lib/db.ts`: the votes, in Postgres. Set
  `DATABASE_URL` to use a server; without it an embedded Postgres (PGlite)
  stores them in `.data/`.
- One ballot per device: the device id is the table's primary key. It is kept
  in an httpOnly cookie and in localStorage, so clearing one does not make a
  new voter.

Nominee logos are trademarks of their owners.
