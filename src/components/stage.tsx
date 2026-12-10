"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { z } from "zod";
import {
  CopilotKitProvider,
  useConfigureSuggestions,
  useDefaultRenderTool,
  useFrontendTool,
} from "@copilotkit/react-core/v2";
import { GenerativeUISurface } from "@copilotkit/react-core/v2/generative-ui";
import type { GenerativeUIConfig } from "@copilotkit/react-core/v2/generative-ui";
import { CATEGORY_IDS } from "@/lib/categories";
import { SplitBySchema } from "@/lib/schema";
import { Trophy3D } from "./trophy-3d";
import { awardsUI } from "./stage-catalog";
import { AnalystChat } from "./analyst-chat";

const generativeUI: GenerativeUIConfig = { ui: awardsUI };

/** The analyst's only source of numbers. It is not exposed over WebMCP. */
function AnalystTools() {
  // The built-in row for a tool call. Its calls can fold into the chat's one-line summary of a reply's work.
  useDefaultRenderTool();
  useFrontendTool({
    name: "get_results",
    description:
      "Read the live results of The Agent Awards. With no category, returns every category's votes as rows, sorted from most to fewest. With a category, returns that category only. Pass splitBy to also split a category's votes into groups: 'via' for ballots cast by a person or by an agent, or another category's id to group voters by what they picked there.",
    parameters: z.object({
      category: z.enum(CATEGORY_IDS).optional(),
      splitBy: SplitBySchema.default("none"),
    }),
    handler: async ({ category, splitBy }) => {
      const query = new URLSearchParams({ splitBy });
      if (category) query.set("category", category);
      const response = await fetch(`/api/results?${query}`);
      return JSON.stringify(await response.json());
    },
  });

  useFrontendTool({
    name: "get_voter_stats",
    description:
      "Read who voted and how, with no picks: total ballots; castBy (by hand or an agent); devices (phone, tablet, desktop); systems; browsers; places (from time zones); languages; changedTheirMind (voters who changed a pick); secondsToVote (fastest, median, slowest); and pace, the ballots in each of twelve slices of time. Lists are rows of name and votes, most common first. described is how many ballots carry device facts: older ballots do not.",
    parameters: z.object({}),
    handler: async () => {
      const response = await fetch("/api/voters");
      const stats = await response.json();
      // Clock times in the room's own time zone, ready to use as labels.
      const pace = (stats.pace ?? []).map((slice: { at: string; votes: number }) => ({
        label: new Date(slice.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
        votes: slice.votes,
      }));
      return JSON.stringify({ ...stats, pace });
    },
  });

  useConfigureSuggestions({
    available: "always",
    suggestions: [
      { title: "The standings", message: "Show me the standings in every category." },
      { title: "Open the envelope", message: "Open the envelope for Agent of the Year." },
      {
        title: "Humans vs agents",
        message: "For Agent of the Year, how did the agents vote, compared with the humans? Show it in 3D.",
      },
      { title: "Who voted", message: "Who is in this room? Show me the voters." },
      { title: "Every winner", message: "Bring out an envelope for every category." },
    ],
  });

  return null;
}

function useLiveTotal() {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    let stopped = false;
    const load = () =>
      fetch("/api/results")
        .then((r) => r.json())
        .then((results: { total: number }) => {
          if (!stopped) setTotal(results.total);
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);
  return total;
}

/** What the stage shows until the analyst renders: how to vote, and how many have. */
function Lobby({ total }: { total: number | null }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  return (
    <div className="lobby">
      <div>
        <Trophy3D className="lobby-trophy" />
        <h1 className="title lobby-title">
          The Agent Awards
        </h1>
        <p className="mt-5 text-2xl text-dim">
          Six categories. Scan to vote, or send your agent.
        </p>
        <p aria-live="polite" className="mt-12 flex items-baseline gap-4">
          <span className="title text-[6rem] leading-none text-gold tabular-nums">
            {total ?? 0}
          </span>
          <span className="text-2xl">
            {total === 1 ? "ballot cast" : "ballots cast"}
          </span>
        </p>
      </div>
      <div>
        <div className="lobby-qr chamfer bg-white p-[6%]" style={{ "--c": "20px" } as React.CSSProperties}>
          {origin ? (
            <QRCodeSVG value={origin} size={320} bgColor="#ffffff" fgColor="#000000" />
          ) : (
            <svg viewBox="0 0 1 1" />
          )}
        </div>
        <p className="mt-4 text-center text-2xl font-semibold">
          {origin.replace(/^https?:\/\//, "")}
        </p>
      </div>
    </div>
  );
}

function Screen() {
  const total = useLiveTotal();
  // A new answer starts at its top: when the stage's root piece is replaced, scroll back up.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = body.current;
    if (!scroller) return;
    let root: Element | null = null;
    const watch = new MutationObserver(() => {
      const next = scroller.querySelector(".stage-main [data-piece]");
      if (next !== root) scroller.scrollTo({ top: 0 });
      root = next;
    });
    watch.observe(scroller, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  // The chat has a dark theme: it follows a "dark" class on the page.
  useEffect(() => {
    document.documentElement.classList.add("dark");
    return () => document.documentElement.classList.remove("dark");
  }, []);
  return (
    <div className="stage">
      <header className="stage-marquee">
        <GenerativeUISurface
            autoScroll={false}
          id="marquee"
          ui={awardsUI}
          components={["Ticker"]}
          description="A thin strip across the top of the big screen. One Ticker with the two to five headline numbers behind the answer on the stage."
        />
      </header>
      <div className="stage-body" ref={body}>
        <div className="stage-cols">
        <main className="stage-main">
          <GenerativeUISurface
            autoScroll={false}
            id="stage"
            ui={awardsUI}
            components={[
              "Board",
              "Leaderboard",
              "Breakdown",
              "Podium3D",
              "Matrix3D",
              "Ring3D",
              "Timeline3D",
              "Stat",
              "WinnerEnvelope",
            ]}
            description="The big screen that the audience watches. The main answer goes here: a Board root that holds charts, or envelopes."
            fallback={<Lobby total={total} />}
          />
        </main>
        <aside className="stage-wing">
          <GenerativeUISurface
            autoScroll={false}
            id="wing"
            ui={awardsUI}
            components={["Board", "HotTake", "Stat", "Ring3D"]}
            description="A narrow column beside the stage, for the commentary on the answer: a Board with columns 1 that holds a HotTake, and one or two Stats or a Ring3D."
          />
        </aside>
        </div>
      </div>
      <AnalystChat />
    </div>
  );
}

/** The presenter's view: the big screen, and the analyst agent in a panel that opens over it. */
export function Stage() {
  return (
    <CopilotKitProvider
      runtimeUrl="/api/copilotkit"
      generativeUI={generativeUI}
      enableInspector={false}
    >
      <AnalystTools />
      <Screen />
    </CopilotKitProvider>
  );
}
