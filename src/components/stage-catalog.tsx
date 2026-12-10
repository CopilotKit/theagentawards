"use client";

import { useState } from "react";
import { z } from "zod";
import {
  createGenerativeUI,
  type GenerativeUIComponentProps,
} from "@copilotkit/react-core/v2/generative-ui";
import { NomineeArt, Trophy } from "@/components/art";
import { Chart3D, bars, matrix, ring } from "@/components/chart-3d";
import { findNominee } from "@/lib/categories";

const Row = z.object({
  name: z.string().describe("The nominee's name, copied from get_results"),
  votes: z.number().int().nonnegative(),
});

/** A nominee's logo in a small framed square. */
function Badge({ name, size = "size-12" }: { name: string; size?: string }) {
  const nominee = findNominee(name);
  // A nominee with no picture gets no badge.
  if (nominee && !nominee.art) return null;
  const art = nominee?.art ?? { glyph: name.slice(0, 2) };
  return (
    <span
      className={`chamfer grid ${size} flex-none place-items-center bg-coal p-2.5`}
      style={{ "--c": "7px", "--glyph": "1.1rem" } as React.CSSProperties}
    >
      <NomineeArt art={art} />
    </span>
  );
}

// Segments of one bar: gold for the first nominee, then lighter greys.
const SHADES = ["#d4af37", "#ffffff", "#bdbdbd", "#8a8a8a", "#5e5e5e", "#414141", "#2c2c2c"];

function Board({
  title,
  columns = 2,
  children,
}: GenerativeUIComponentProps<typeof awardsUI, "Board">) {
  return (
    <section data-piece className="board">
      {title ? (
        <>
          <h2 className="title board-title">{title}</h2>
          <div className="rule mt-5 mb-8" aria-hidden>
            <span />
          </div>
        </>
      ) : null}
      <div className="board-grid" data-columns={columns}>{children}</div>
    </section>
  );
}

function Leaderboard({
  title,
  rows: given = [],
}: GenerativeUIComponentProps<typeof awardsUI, "Leaderboard">) {
  const rows = rowsOf(given);
  const max = Math.max(1, ...rows.map((row) => row.votes));
  return (
    <article data-piece>
      <h3 className="title text-4xl text-gold">{title}</h3>
      <ol className="mt-5 grid gap-3">
        {rows.map((row, index) => {
          // Only a nominee with votes can lead.
          const leads = index === 0 && row.votes > 0;
          return (
            <li
              key={row.name}
              className={`flex items-center gap-4 ${leads ? "text-gold" : ""}`}
            >
              <Badge name={row.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="truncate text-xl font-semibold">{row.name}</span>
                  <span className="title text-3xl tabular-nums">{row.votes}</span>
                </div>
                <div className="mt-1 h-1.5 bg-line">
                  <div
                    className="bar h-full bg-current"
                    style={{ transform: `scaleX(${row.votes / max})` }}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </article>
  );
}

function Breakdown({
  title,
  groups: given = [],
}: GenerativeUIComponentProps<typeof awardsUI, "Breakdown">) {
  const groups = whole(given);
  // Every group lists the same nominees. Color them by their overall order.
  const totals = new Map<string, number>();
  for (const group of groups) {
    for (const row of group.rows) {
      totals.set(row.name, (totals.get(row.name) ?? 0) + row.votes);
    }
  }
  const names = [...totals.keys()].sort((a, b) => totals.get(b)! - totals.get(a)!);
  const shade = (name: string) => SHADES[names.indexOf(name) % SHADES.length];
  return (
    <article data-piece className="span-all">
      <h3 className="title text-4xl text-gold">{title}</h3>
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-medium">
        {names.map((name) => (
          <li key={name} className="flex items-center gap-2">
            <span aria-hidden className="size-3" style={{ background: shade(name) }} />
            {name}
          </li>
        ))}
      </ul>
      <div className="mt-6 grid gap-5">
        {groups.map((group) => {
          const voted = group.rows.filter((row) => row.votes > 0);
          return (
            <div key={group.label}>
              <div className="flex items-baseline justify-between text-xl font-semibold">
                <span>{group.label}</span>
                <span className="title text-3xl tabular-nums">{group.total}</span>
              </div>
              <div className="mt-2 flex h-8 gap-0.5 bg-line">
                {voted.map((row) => (
                  <div
                    key={row.name}
                    title={`${row.name}: ${row.votes}`}
                    className="h-full"
                    style={{
                      width: `${(row.votes / Math.max(1, group.total)) * 100}%`,
                      background: shade(row.name),
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function Stat({
  label,
  value = "",
  caption,
}: GenerativeUIComponentProps<typeof awardsUI, "Stat">) {
  return (
    <article data-piece className="stat">
      <p
        className="title stat-value"
        style={{ "--n": Math.max(2, value.length) } as React.CSSProperties}
      >
        {value}
      </p>
      <p className="mt-2 text-2xl font-semibold">{label}</p>
      {caption ? <p className="mt-2 text-lg text-dim">{caption}</p> : null}
    </article>
  );
}

function HotTake({
  headline,
  body,
}: GenerativeUIComponentProps<typeof awardsUI, "HotTake">) {
  return (
    <article data-piece className="hot-take chamfer bg-gold p-0.5" style={{ "--c": "18px" } as React.CSSProperties}>
      <div className="chamfer h-full bg-black p-7" style={{ "--c": "17px" } as React.CSSProperties}>
        <p className="title text-5xl">{headline}</p>
        <p className="mt-4 text-xl text-dim">{body}</p>
      </div>
    </article>
  );
}

/** Pieces of gold and white that fly out when an envelope opens. */
const CONFETTI = Array.from({ length: 30 }, (_, index) => {
  const angle = (index / 30) * Math.PI * 2 + (index % 3) * 0.2;
  const reach = 9 + ((index * 7) % 10);
  return {
    "--x": `${Math.cos(angle) * reach}rem`,
    "--y": `${Math.sin(angle) * reach - 5}rem`,
    "--r": `${(index % 2 ? 1 : -1) * (200 + index * 23)}deg`,
    "--d": `${(index % 6) * 35}ms`,
    "--s": `${0.4 + (index % 4) * 0.16}rem`,
    "--c": index % 3 === 0 ? "#ffffff" : "#d4af37",
  } as React.CSSProperties;
});

function WinnerEnvelope({
  category,
  winner,
  votes,
  total,
}: GenerativeUIComponentProps<typeof awardsUI, "WinnerEnvelope">) {
  const [open, setOpen] = useState(false);
  const art = findNominee(winner)?.art;
  return (
    <div data-piece className="envelope-scene" data-open={open}>
      <p className="title envelope-category">{category}</p>
      <button
        type="button"
        className="envelope"
        aria-expanded={open}
        aria-label={open ? `${category}: the winner is ${winner}` : `Open the envelope for ${category}`}
        onClick={() => setOpen(true)}
      >
        {open ? (
          <>
            <span className="envelope-rays" aria-hidden />
            <span className="envelope-confetti" aria-hidden>
              {CONFETTI.map((style, index) => (
                <i key={index} style={style} data-bar={index % 4 === 1} />
              ))}
            </span>
          </>
        ) : null}
        <span className="envelope-back" />
        <span className="envelope-letter">
          {/* The winner is not in the page until the envelope opens. */}
          {open ? (
            <>
              <span className="envelope-for">{category}</span>
              {art ? (
                <span className="envelope-art">
                  <NomineeArt art={art} />
                </span>
              ) : null}
              <span className="title envelope-winner">{winner}</span>
              <span className="envelope-votes">
                {votes} of {total} votes
              </span>
            </>
          ) : null}
        </span>
        <svg className="envelope-pocket" viewBox="0 0 100 62.5" preserveAspectRatio="none" aria-hidden>
          <path d="M0 0 50 34 100 0V62.5H0Z" />
          <path d="M0 62.5 37 25.200M100 62.5 63 25.200" />
        </svg>
        <svg className="envelope-flap" viewBox="0 0 100 62.5" preserveAspectRatio="none" aria-hidden>
          <path d="M0 0H100L50 36Z" />
        </svg>
        <Trophy className="envelope-seal" />
      </button>
    </div>
  );
}

function Chart({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article data-piece className="span-all">
      <h3 className="title text-4xl text-gold">{title}</h3>
      {children}
    </article>
  );
}

type Group = { label: string; total: number; rows: { name: string; votes: number }[] };

/**
 * Props arrive in pieces while the agent writes them. A group may not have its
 * rows yet, and a row may not have its votes: draw what is whole.
 */
const whole = (groups: Partial<Group>[]): Group[] =>
  groups
    .filter((group) => group?.label)
    .map((group) => ({
      label: group.label!,
      total: group.total ?? 0,
      rows: rowsOf(group.rows ?? []),
    }));

/** The rows that have arrived whole. */
const rowsOf = (rows: Partial<{ name: string; votes: number }>[]) =>
  rows.filter(
    (row): row is { name: string; votes: number } =>
      Boolean(row?.name) && typeof row.votes === "number",
  );

const say = (rows: { name: string; votes: number }[]) =>
  rows.map((row) => `${row.name} ${row.votes}`).join(", ");

function Podium3D({
  title,
  rows: given = [],
}: GenerativeUIComponentProps<typeof awardsUI, "Podium3D">) {
  const rows = rowsOf(given);
  return (
    <Chart title={title}>
      <Chart3D build={bars(rows)} dataKey={JSON.stringify(rows)} label={`${title}: ${say(rows)}`} />
    </Chart>
  );
}

function Timeline3D({ title, points = [] }: GenerativeUIComponentProps<typeof awardsUI, "Timeline3D">) {
  const rows = rowsOf(points.map((point) => ({ name: point?.label, votes: point?.votes })));
  return (
    <Chart title={title}>
      <Chart3D
        build={bars(rows, false)}
        dataKey={JSON.stringify(rows)}
        label={`${title}: ${say(rows)}`}
      />
    </Chart>
  );
}

function Matrix3D({ title, groups: given = [] }: GenerativeUIComponentProps<typeof awardsUI, "Matrix3D">) {
  const groups = whole(given);
  return (
    <Chart title={title}>
      <Chart3D
        build={matrix(groups)}
        dataKey={JSON.stringify(groups)}
        label={`${title}. ${groups.map((group) => `${group.label}: ${say(group.rows.filter((row) => row.votes > 0))}`).join(". ")}`}
        className="h-[34rem]"
      />
    </Chart>
  );
}

function Ring3D({
  title,
  slices: given = [],
}: GenerativeUIComponentProps<typeof awardsUI, "Ring3D">) {
  const slices = rowsOf(given)
    .filter((slice) => slice.votes > 0)
    .sort((left, right) => right.votes - left.votes);
  const total = Math.max(1, slices.reduce((sum, slice) => sum + slice.votes, 0));
  return (
    <article data-piece>
      <h3 className="title text-4xl text-gold">{title}</h3>
      <Chart3D
        build={ring(slices)}
        dataKey={JSON.stringify(slices)}
        label={`${title}: ${say(slices)}`}
        className="h-[19rem]"
      />
      <ul className="ring-legend">
        {slices.map((slice, index) => (
          <li key={slice.name}>
            <span aria-hidden data-rank={Math.min(index, 2)} />
            <span className="ring-name">{slice.name}</span>
            <span className="title ring-share">{Math.round((slice.votes / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

function Ticker({ items = [] }: GenerativeUIComponentProps<typeof awardsUI, "Ticker">) {
  return (
    <ul data-piece className="ticker">
      {items
        .filter((item) => item?.label && item.value)
        .slice(0, 4)
        .map((item) => (
        <li key={item.label}>
          <span className="title ticker-value">{item.value}</span>
          <span className="ticker-label">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

export const awardsUI = createGenerativeUI({
  id: "goty-ballot/awards@2",
  components: {
    Board: {
      component: Board,
      description:
        "The root of a view: an optional title over a grid of the components in children. Use columns 3 for a row of WinnerEnvelopes or Stats, 1 in a narrow place.",
      props: z.object({
        title: z.string().optional(),
        columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
      }),
      slots: { children: "multiple" },
    },
    Leaderboard: {
      component: Leaderboard,
      description:
        "Ranked bars of votes per nominee in one category. Copy the rows of that category from get_results, in the order given, and use the category's title as the title.",
      props: z.object({ title: z.string(), rows: z.array(Row) }),
    },
    Breakdown: {
      component: Breakdown,
      description:
        "One category's votes split by group of voters, one bar per group. Copy the groups of get_results called with splitBy.",
      props: z.object({
        title: z.string(),
        groups: z.array(
          z.object({
            label: z.string(),
            total: z.number().int().nonnegative(),
            rows: z.array(Row),
          }),
        ),
      }),
    },
    Stat: {
      component: Stat,
      description: "One big number with a label. value is the number alone, such as 26 or 58%: at most five characters. The label says what it counts.",
      props: z.object({
        label: z.string(),
        value: z.string(),
        caption: z.string().optional(),
      }),
    },
    HotTake: {
      component: HotTake,
      description:
        "One playful observation that the numbers support, such as which agent's fans disagree with the room.",
      props: z.object({ headline: z.string(), body: z.string() }),
    },
    WinnerEnvelope: {
      component: WinnerEnvelope,
      description:
        "A sealed envelope. The presenter clicks it: the flap lifts and the winner's card rises out. Render it only when asked for an envelope or a winner. One envelope: alone in a Board with no title. Every winner: one envelope per category in a Board with columns 3.",
      props: z.object({
        category: z.string().describe("The category title, for example: Agent of the Year"),
        winner: z.string().describe("The nominee with the most votes"),
        votes: z.number().int().nonnegative(),
        total: z.number().int().nonnegative(),
      }),
    },
    Podium3D: {
      component: Podium3D,
      description:
        "A 3D chart the presenter can turn: one metal bar per nominee in one category, the leader in gold. The showpiece for one category's result. Copy that category's rows from get_results, in the order given.",
      props: z.object({ title: z.string(), rows: z.array(Row) }),
    },
    Matrix3D: {
      component: Matrix3D,
      description:
        "A 3D field of bars: one row of bars per group of voters, one column per nominee. The showpiece for a split. Copy the groups of get_results called with splitBy.",
      props: z.object({
        title: z.string(),
        groups: z.array(
          z.object({
            label: z.string(),
            total: z.number().int().nonnegative(),
            rows: z.array(Row),
          }),
        ),
      }),
    },
    Ring3D: {
      component: Ring3D,
      description:
        "A 3D ring cut into shares, largest in gold, with the total in the middle. For how the voters divide: by hand or by agent, phone or desktop, browser, place. Copy a list from get_voter_stats. Five slices at most.",
      props: z.object({
        title: z.string(),
        slices: z.array(z.object({ name: z.string(), votes: z.number().int().nonnegative() })),
      }),
    },
    Timeline3D: {
      component: Timeline3D,
      description:
        "3D bars in time order, the busiest in gold. For the pace of voting: copy pace from get_voter_stats as it is: each point already has its label.",
      props: z.object({
        title: z.string(),
        points: z.array(z.object({ label: z.string(), votes: z.number().int().nonnegative() })),
      }),
    },
    Ticker: {
      component: Ticker,
      description:
        "A strip of two to four headline facts. Each value is one number or one name, at most 14 characters, never two facts joined together. Each label is one to three words. The only component of the marquee.",
      props: z.object({
        items: z.array(z.object({ label: z.string(), value: z.string() })),
      }),
    },
  },
});
