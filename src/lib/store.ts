import {
  CATEGORIES,
  getCategory,
  nomineeName,
  type CategoryId,
  type Picks,
} from "./categories";

/** Who filled in the ballot: a person tapping the form, or an agent calling a tool. */
export type Via = "human" | "agent";

export type Ballot = { picks: Picks; via: Via; at: number };

/** How to split a category's votes: by who cast them, or by the voters' pick in another category. */
export type SplitBy = "none" | "via" | CategoryId;

type Row = { name: string; votes: number };

// Where the ballots live. On a serverless host every request can land on a
// different instance, so the votes go to Redis (Upstash, over its REST API)
// when its credentials are set. Without them, one process holds every vote in
// memory: fine for `next dev` and for a single long-lived server.
const REDIS_URL = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "agent-awards:ballots";

const g = globalThis as unknown as { __agentAwards?: Map<string, Ballot> };
const memory = (g.__agentAwards ??= new Map<string, Ballot>());

/** Runs one Redis command, for example ["HGET", key, field]. */
async function redis<T>(command: string[]): Promise<T> {
  const response = await fetch(REDIS_URL!, {
    method: "POST",
    headers: { authorization: `Bearer ${REDIS_TOKEN}` },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  const body = (await response.json()) as { result?: T; error?: string };
  if (!response.ok || body.error) {
    throw new Error(`Vote store: ${body.error ?? response.statusText}`);
  }
  return body.result as T;
}

const useRedis = Boolean(REDIS_URL && REDIS_TOKEN);

export async function getBallot(voterId: string): Promise<Ballot | undefined> {
  if (!useRedis) return memory.get(voterId);
  const stored = await redis<string | null>(["HGET", KEY, voterId]);
  return stored ? (JSON.parse(stored) as Ballot) : undefined;
}

/** One ballot per voter: a second submit replaces the first. */
export async function saveBallot(voterId: string, picks: Picks, via: Via): Promise<Ballot> {
  const saved = { picks, via, at: Date.now() };
  if (useRedis) await redis(["HSET", KEY, voterId, JSON.stringify(saved)]);
  else memory.set(voterId, saved);
  return saved;
}

export async function resetBallots(): Promise<void> {
  if (useRedis) await redis(["DEL", KEY]);
  else memory.clear();
}

async function allBallots(): Promise<Ballot[]> {
  if (!useRedis) return [...memory.values()];
  // HGETALL answers with a flat list: field, value, field, value.
  const flat = await redis<string[]>(["HGETALL", KEY]);
  return flat.filter((_, index) => index % 2 === 1).map((value) => JSON.parse(value) as Ballot);
}

function tally(id: CategoryId, list: Ballot[]): Row[] {
  return getCategory(id)
    .nominees.map((nominee) => ({
      name: nominee.name,
      votes: list.filter((b) => b.picks[id] === nominee.id).length,
    }))
    .sort((a, b) => b.votes - a.votes);
}

function split(id: CategoryId, list: Ballot[], splitBy: SplitBy) {
  if (splitBy === "none" || splitBy === id) return undefined;
  const groups =
    splitBy === "via"
      ? (["human", "agent"] as const).map((via) => ({
          label: via === "human" ? "Cast by hand" : "Cast by an agent",
          list: list.filter((b) => b.via === via),
        }))
      : getCategory(splitBy).nominees.map((nominee) => ({
          label: `${nomineeName(splitBy, nominee.id)} voters`,
          list: list.filter((b) => b.picks[splitBy] === nominee.id),
        }));
  return groups
    .filter((group) => group.list.length > 0)
    .map((group) => ({
      label: group.label,
      total: group.list.length,
      rows: tally(id, group.list),
    }))
    .sort((a, b) => b.total - a.total);
}

/** Every category's votes, or one category's votes with an optional split. */
export async function getResults(category?: CategoryId, splitBy: SplitBy = "none") {
  const all = await allBallots();
  const ids = category ? [category] : CATEGORIES.map((c) => c.id);
  return {
    total: all.length,
    categories: ids.map((id) => ({
      id,
      title: getCategory(id).title,
      rows: tally(id, all),
      groups: split(id, all, splitBy),
    })),
  };
}
