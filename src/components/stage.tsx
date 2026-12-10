"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { z } from "zod";
import {
  CopilotChat,
  CopilotKitProvider,
  useConfigureSuggestions,
  useFrontendTool,
} from "@copilotkit/react-core/v2";
import { GenerativeUISurface } from "@copilotkit/react-core/v2/generative-ui";
import type { GenerativeUIConfig } from "@copilotkit/react-core/v2/generative-ui";
import { CATEGORY_IDS } from "@/lib/categories";
import { SplitBySchema } from "@/lib/schema";
import { Trophy3D } from "./trophy-3d";
import { awardsUI } from "./stage-catalog";

const generativeUI: GenerativeUIConfig = { ui: awardsUI };

/** The analyst's only source of numbers. It is not exposed over WebMCP. */
function AnalystTools() {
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

  useConfigureSuggestions({
    available: "always",
    suggestions: [
      { title: "The standings", message: "Show me the standings in every category." },
      {
        title: "Agents by protocol",
        message:
          "Split Best Supporting Protocol by what people picked for Agent of the Year, with a hot take.",
      },
      {
        title: "Humans vs agents",
        message: "For Agent of the Year, how did the agents vote, compared with the humans?",
      },
      { title: "Open the envelope", message: "Open the envelope for Agent of the Year." },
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
    <div className="grid min-h-full items-center gap-14 xl:grid-cols-[1fr_auto]">
      <div>
        <Trophy3D className="w-96" />
        <h1 className="title mt-8 text-[clamp(4rem,8vw,6rem)]">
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
        <div className="chamfer bg-white p-6" style={{ "--c": "20px" } as React.CSSProperties}>
          {origin ? (
            <QRCodeSVG value={origin} size={320} bgColor="#ffffff" fgColor="#000000" />
          ) : (
            <div className="size-[320px]" />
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
  return (
    <div className="grid h-screen grid-cols-[1fr_400px]">
      <main className="overflow-auto p-12">
        <GenerativeUISurface
          id="results"
          ui={awardsUI}
          description="The big screen that the audience watches. Render every answer about the poll here: a Board root that holds Leaderboard, Breakdown, Stat and HotTake components. When asked to open the envelope, replace everything with a Board that holds one WinnerEnvelope."
          fallback={<Lobby total={total} />}
        />
      </main>
      <aside className="bg-white text-black">
        <CopilotChat
          labels={{ chatInputPlaceholder: "Ask about the room's votes" }}
        />
      </aside>
    </div>
  );
}

/** The presenter's view: the big screen on the left, the analyst agent on the right. */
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
