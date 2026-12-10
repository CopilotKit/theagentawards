# The Agent Awards

A ballot for a live audience. People vote on their phones; an agent can cast the
same ballot over [WebMCP](https://webmachinelearning.github.io/webmcp/), through
CopilotKit frontend tools marked `webmcp: true`. A presenter view at `/stage`
shows the QR code and an on-page analyst agent that draws the results.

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
- `src/lib/store.ts`: the votes. Redis (Upstash REST) when `KV_REST_API_URL` and
  `KV_REST_API_TOKEN` are set, otherwise this process's memory.

Nominee logos are trademarks of their owners.
