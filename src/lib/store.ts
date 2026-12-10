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
export async function saveBallot(deviceId: string, picks: Picks, via: Via): Promise<Ballot> {
  const rows = await query<Stored>(
    `insert into ballots (device_id, picks, via) values ($1, $2::jsonb, $3)
     on conflict (device_id) do update
       set picks = excluded.picks, via = excluded.via, cast_at = now()
     returning ${COLUMNS}`,
    [deviceId, JSON.stringify(picks), via],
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
