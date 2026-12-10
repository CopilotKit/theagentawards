import {
  CATEGORIES,
  getCategory,
  nomineeName,
  type CategoryId,
  type Picks,
} from "./categories";
import { query } from "./db";

/** Who filled in the ballot: a person tapping the form, or an agent calling a tool. */
export type Via = "human" | "agent";

export type Ballot = { picks: Picks; via: Via; at: number };

/**
 * Coarse facts about a voter's device. The page sends the first group; the
 * server reads the second from the browser's user-agent. Nothing here names a person.
 */
export type VoterMeta = {
  /** Time zone, such as "America/Los_Angeles". */
  tz?: string;
  /** Browser language, such as "en-US". */
  lang?: string;
  /** Seconds from opening the page to casting. */
  seconds?: number;
  /** Viewport width in CSS pixels. */
  width?: number;
  device?: "phone" | "tablet" | "computer";
  os?: string;
  browser?: string;
};

/** How to split a category's votes: by who cast them, or by the voters' pick in another category. */
export type SplitBy = "none" | "via" | CategoryId;

type Row = { name: string; votes: number };

type Stored = { picks: Picks; via: Via; at: string };

const fromRow = (row: Stored): Ballot => ({ ...row, at: Number(row.at) });

const COLUMNS = "picks, via, (extract(epoch from cast_at) * 1000)::bigint as at";

/** The ballot that this device cast, if any. */
export async function getBallot(deviceId: string): Promise<Ballot | undefined> {
  const rows = await query<Stored>(
    `select ${COLUMNS} from ballots where device_id = $1`,
    [deviceId],
  );
  return rows[0] ? fromRow(rows[0]) : undefined;
}

/** One ballot per device: the device id is the primary key, so a second submit replaces the first. */
export async function saveBallot(
  deviceId: string,
  picks: Picks,
  via: Via,
  meta: VoterMeta = {},
): Promise<Ballot> {
  // On a change, the facts from the first cast stay (the time it took to vote
  // is only true once); a later cast only fills in what was missing.
  const rows = await query<Stored>(
    `insert into ballots (device_id, picks, via, meta, first_at)
     values ($1, $2::jsonb, $3, $4::jsonb, now())
     on conflict (device_id) do update
       set picks = excluded.picks, via = excluded.via, cast_at = now(),
           casts = ballots.casts + 1, meta = excluded.meta || ballots.meta
     returning ${COLUMNS}`,
    [deviceId, JSON.stringify(picks), via, JSON.stringify(meta)],
  );
  return fromRow(rows[0]);
}

export async function resetBallots(): Promise<void> {
  await query("delete from ballots");
}

async function allBallots(): Promise<Ballot[]> {
  return (await query<Stored>(`select ${COLUMNS} from ballots`)).map(fromRow);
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

type VoterRow = { via: Via; meta: VoterMeta; casts: number; first: string };

/** Counts of one fact across the voters, most common first. Voters without it are left out. */
function count(values: (string | undefined)[]) {
  const totals = new Map<string, number>();
  for (const value of values) {
    if (value) totals.set(value, (totals.get(value) ?? 0) + 1);
  }
  return [...totals]
    .map(([name, votes]) => ({ name, votes }))
    .sort((a, b) => b.votes - a.votes);
}

/** "America/Los_Angeles" reads as "Los Angeles". */
const place = (tz?: string) => tz?.split("/").pop()?.replaceAll("_", " ");

/** Who voted and how: devices, places, speed, changes, and the pace of voting. No picks. */
export async function getVoterStats() {
  const voters = await query<VoterRow>(
    `select via, meta, casts, (extract(epoch from coalesce(first_at, cast_at)) * 1000)::bigint as first
     from ballots order by 4`,
  );
  const seconds = voters
    .map((voter) => voter.meta.seconds)
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => a - b);
  const times = voters.map((voter) => Number(voter.first));

  // The pace of voting: ballots per slice of time, in twelve slices from the first cast to the last.
  const SLICES = 12;
  const start = times[0] ?? 0;
  const span = Math.max(1, (times.at(-1) ?? 0) - start);
  const pace = Array.from({ length: SLICES }, (_, index) => ({
    at: new Date(start + (span * index) / SLICES).toISOString(),
    votes: 0,
  }));
  for (const time of times) {
    pace[Math.min(SLICES - 1, Math.floor(((time - start) / span) * SLICES))].votes += 1;
  }

  return {
    total: voters.length,
    /** How many ballots carry device facts. Ballots cast before these were collected do not. */
    described: voters.filter((voter) => voter.meta.device).length,
    castBy: count(voters.map((voter) => (voter.via === "agent" ? "An agent" : "By hand"))),
    devices: count(voters.map((voter) => voter.meta.device)),
    systems: count(voters.map((voter) => voter.meta.os)),
    browsers: count(voters.map((voter) => voter.meta.browser)),
    places: count(voters.map((voter) => place(voter.meta.tz))),
    languages: count(voters.map((voter) => voter.meta.lang)),
    changedTheirMind: voters.filter((voter) => voter.casts > 1).length,
    secondsToVote: seconds.length
      ? {
          fastest: seconds[0],
          median: seconds[Math.floor(seconds.length / 2)],
          slowest: seconds.at(-1),
        }
      : null,
    firstVoteAt: times.length ? new Date(start).toISOString() : null,
    lastVoteAt: times.length ? new Date(times.at(-1)!).toISOString() : null,
    pace,
  };
}
