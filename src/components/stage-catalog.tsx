"use client";

import { useState } from "react";
import { z } from "zod";
import {
  createGenerativeUI,
  type GenerativeUIComponentProps,
} from "@copilotkit/react-core/v2/generative-ui";
import { Check, NomineeArt, Trophy } from "@/components/art";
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
  children,
}: GenerativeUIComponentProps<typeof awardsUI, "Board">) {
  return (
    <section>
      {title ? (
        <>
          <h2 className="title text-[clamp(3rem,5.5vw,5rem)]">{title}</h2>
          <div className="rule mt-5 mb-8" aria-hidden>
            <span />
          </div>
        </>
      ) : null}
      <div className="grid gap-x-12 gap-y-10 xl:grid-cols-2">{children}</div>
    </section>
  );
}

function Leaderboard({
  title,
  rows,
}: GenerativeUIComponentProps<typeof awardsUI, "Leaderboard">) {
  const max = Math.max(1, ...rows.map((row) => row.votes));
  return (
    <article>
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
  groups,
}: GenerativeUIComponentProps<typeof awardsUI, "Breakdown">) {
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
    <article className="xl:col-span-2">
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
  value,
  caption,
}: GenerativeUIComponentProps<typeof awardsUI, "Stat">) {
  return (
    <article>
      <p className="title text-[7rem] leading-none text-gold tabular-nums">{value}</p>
      <p className="mt-1 text-2xl font-semibold">{label}</p>
      {caption ? <p className="mt-2 text-lg text-dim">{caption}</p> : null}
    </article>
  );
}

function HotTake({
  headline,
  body,
}: GenerativeUIComponentProps<typeof awardsUI, "HotTake">) {
  return (
    <article className="chamfer bg-gold p-0.5" style={{ "--c": "18px" } as React.CSSProperties}>
      <div className="chamfer h-full bg-black p-7" style={{ "--c": "17px" } as React.CSSProperties}>
        <p className="title text-5xl">{headline}</p>
        <p className="mt-4 text-xl text-dim">{body}</p>
      </div>
    </article>
  );
}

function WinnerEnvelope({
  category,
  winner,
  votes,
  total,
}: GenerativeUIComponentProps<typeof awardsUI, "WinnerEnvelope">) {
  const [open, setOpen] = useState(false);
  const art = findNominee(winner)?.art;
  return (
    <div className="grid place-items-center gap-10 py-10 xl:col-span-2">
      <p className="title text-center text-6xl">{category}</p>
      <button
        type="button"
        className="envelope chamfer"
        style={{ "--c": "22px" } as React.CSSProperties}
        data-open={open}
        aria-expanded={open}
        aria-label={open ? `The winner is ${winner}` : "Open the envelope"}
        onClick={() => setOpen(true)}
      >
        <span className="envelope-card">
          {/* The winner is not in the page until the envelope opens. */}
          {open ? (
            <span className="grid justify-items-center gap-4">
              {art ? (
                <span className="block size-24" style={{ "--glyph": "4rem" } as React.CSSProperties}>
                  <NomineeArt art={art} />
                </span>
              ) : null}
              <span className="title text-6xl">{winner}</span>
              <span className="text-xl font-semibold tabular-nums">
                {votes} of {total} votes
              </span>
            </span>
          ) : null}
        </span>
        <span className="envelope-door" data-side="left" />
        <span className="envelope-door" data-side="right" />
        <Trophy className="envelope-seal" />
      </button>
      <p className="flex items-center gap-2 text-xl text-dim">
        {open ? (
          <>
            <Check className="size-5 text-gold" />
            Chosen by this room, humans and agents.
          </>
        ) : (
          "Click the envelope to open it."
        )}
      </p>
    </div>
  );
}

export const awardsUI = createGenerativeUI({
  id: "goty-ballot/awards@1",
  components: {
    Board: {
      component: Board,
      description:
        "The root of a results view. Put the ids of Leaderboard, Breakdown, Stat, HotTake or WinnerEnvelope components in children.",
      props: z.object({ title: z.string().optional() }),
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
      description: "One big number with a label, such as the total votes.",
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
        "A sealed envelope that reveals the winner when clicked. Render it only when asked to open the envelope or reveal the winner, alone inside a Board with no title.",
      props: z.object({
        category: z.string().describe("The category title, for example: Agent of the Year"),
        winner: z.string().describe("The nominee with the most votes"),
        votes: z.number().int().nonnegative(),
        total: z.number().int().nonnegative(),
      }),
    },
  },
});
