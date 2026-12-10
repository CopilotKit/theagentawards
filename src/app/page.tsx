"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { CopilotKitProvider, useFrontendTool } from "@copilotkit/react-core/v2";
import {
  CATEGORIES,
  namedPicks,
  type CategoryId,
  type Picks,
} from "@/lib/categories";
import { Check, NomineeArt } from "@/components/art";
import { Trophy3D } from "@/components/trophy-3d";
import { PartialPicksSchema, PicksSchema } from "@/lib/schema";

type Via = "human" | "agent";
type Saved = { picks: Picks; via: Via };
type Draft = Partial<Picks>;

const isComplete = (draft: Draft): draft is Picks =>
  CATEGORIES.every((c) => Boolean(draft[c.id]));

const samePicks = (a: Draft, b: Draft) =>
  CATEGORIES.every((c) => a[c.id] === b[c.id]);

const STORAGE_KEY = "agent-awards:picks";

/** The picks this browser last had on screen. Unknown categories and nominees are dropped. */
function readStoredDraft(): Draft {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    const draft: Draft = {};
    for (const category of CATEGORIES) {
      const pick = stored?.[category.id];
      if (category.nominees.some((nominee) => nominee.id === pick)) {
        draft[category.id] = pick;
      }
    }
    return draft;
  } catch {
    // Private windows and blocked storage: the ballot still works, it just forgets.
    return {};
  }
}

function storeDraft(draft: Draft) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // See readStoredDraft.
  }
}

const DEVICE_KEY = "agent-awards:device";

/**
 * This device's id, as a request header. The server also keeps it in a cookie;
 * this copy lets the server recognise the device after its cookies are cleared.
 */
function deviceHeader(): Record<string, string> {
  try {
    const id = localStorage.getItem(DEVICE_KEY);
    return id ? { "x-device-id": id } : {};
  } catch {
    return {};
  }
}

function rememberDevice(id: string | null | undefined) {
  if (!id) return;
  try {
    localStorage.setItem(DEVICE_KEY, id);
  } catch {
    // See readStoredDraft.
  }
}

async function postBallot(ballot: Saved) {
  const response = await fetch("/api/ballot", {
    method: "POST",
    headers: { "content-type": "application/json", ...deviceHeader() },
    body: JSON.stringify(ballot),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "The ballot was rejected");
  rememberDevice(body.deviceId);
  return body as { ballot: Saved; replaced: boolean };
}

function useBallot() {
  const [draft, setDraft] = useState<Draft>({});
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** Who made the latest change to the picks. */
  const [lastVia, setLastVia] = useState<Via>("human");
  /** How many ballots this page has cast. Each one plays the ceremony. */
  const [casts, setCasts] = useState(0);
  /** True when this device arrived with a ballot it cast on an earlier visit. */
  const [returning, setReturning] = useState(false);

  /** False until the stored picks are on screen, so the first render cannot erase them. */
  const restored = useRef(false);

  useEffect(() => {
    // Picks in this browser's storage win: they are what the voter last saw,
    // and can be newer than the ballot that was cast.
    const stored = readStoredDraft();
    const hasStored = Object.keys(stored).length > 0;
    if (hasStored) setDraft(stored);
    restored.current = true;

    fetch("/api/ballot", { headers: deviceHeader() })
      .then((r) => r.json())
      .then(({ ballot, deviceId }: { ballot: Saved | null; deviceId: string | null }) => {
        rememberDevice(deviceId);
        if (!ballot) return;
        setSaved(ballot);
        setReturning(true);
        if (!hasStored) setDraft(ballot.picks);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (restored.current) storeDraft(draft);
  }, [draft]);

  const pick = useCallback((category: CategoryId, nominee: string) => {
    setLastVia("human");
    setDraft((current) => ({ ...current, [category]: nominee }));
  }, []);

  /** Shows the picks in the form, then saves them. People and agents share this path. */
  const submit = useCallback(async (picks: Picks, via: Via) => {
    setLastVia(via);
    setDraft(picks);
    setError(null);
    setPending(true);
    try {
      const result = await postBallot({ picks, via });
      setSaved(result.ballot);
      setCasts((count) => count + 1);
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong");
      throw cause;
    } finally {
      setPending(false);
    }
  }, []);

  return { draft, pick, saved, error, pending, submit, lastVia, casts, returning };
}

type BallotState = ReturnType<typeof useBallot>;

/**
 * The ballot as tools. `webmcp: true` is the whole integration: any browser
 * agent on this page can now call the same handlers that the form uses.
 */
function BallotTools({ ballot }: { ballot: BallotState }) {
  // Handlers read the latest ballot through a ref, so the tools register once.
  const latest = useRef(ballot);
  latest.current = ballot;

  useFrontendTool({
    name: "get_nominees",
    description:
      "List the six award categories of The Agent Awards and the nominees in each, with their ids. Call this first: submit_ballot only accepts these ids.",
    parameters: z.object({}),
    handler: async () =>
      JSON.stringify({
        categories: CATEGORIES.map(({ id, title, nominees }) => ({
          id,
          title,
          nominees,
        })),
      }),
    webmcp: { annotations: { readOnlyHint: true } },
  });

  useFrontendTool({
    name: "get_my_ballot",
    description:
      "Read the ballot that this browser has already cast, if any. Returns null when this browser has not voted.",
    parameters: z.object({}),
    handler: async () => JSON.stringify({ ballot: latest.current.saved }),
    webmcp: { annotations: { readOnlyHint: true } },
  });

  useFrontendTool({
    name: "submit_ballot",
    description:
      "Cast this browser's full ballot for The Agent Awards: one nominee id for each of the six categories, in a single call. One ballot per browser: a second call replaces the first. Ask the user for any pick you do not know.",
    parameters: PicksSchema,
    handler: async (picks) => {
      const result = await latest.current.submit(picks as Picks, "agent");
      return JSON.stringify({
        status: result.replaced ? "replaced" : "cast",
        ballot: namedPicks(picks as Picks),
      });
    },
    webmcp: true,
  });

  useFrontendTool({
    name: "change_vote",
    description:
      "Change some picks on the ballot that this browser already cast. Pass only the categories to change. Fails when there is no ballot yet: use submit_ballot then.",
    parameters: PartialPicksSchema,
    handler: async (changes) => {
      const current = latest.current.saved;
      if (!current) {
        return JSON.stringify({ error: "No ballot yet. Call submit_ballot first." });
      }
      const changed = Object.entries(changes).filter(([, value]) => value);
      if (changed.length === 0) {
        return JSON.stringify({ error: "Pass at least one category to change." });
      }
      const picks = { ...current.picks, ...Object.fromEntries(changed) } as Picks;
      await latest.current.submit(picks, "agent");
      return JSON.stringify({ status: "changed", ballot: namedPicks(picks) });
    },
    webmcp: true,
  });

  return null;
}

/** After a first pick in a category, bring the next unanswered category into view. */
function showNextCategory(draft: Draft, picked: CategoryId) {
  const next = CATEGORIES.find((c) => c.id !== picked && !draft[c.id]);
  if (!next) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(() => {
    document
      .getElementById(`${next.id}-title`)
      ?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, 520);
}

/** Gold and white pieces that fly out from behind the trophy. Fixed values: no layout shift between renders. */
const CONFETTI = Array.from({ length: 34 }, (_, index) => {
  const angle = index * 2.39996; // The golden angle spreads the pieces evenly.
  const reach = 26 + ((index * 53) % 38);
  return {
    "--x": `${(Math.cos(angle) * reach).toFixed(1)}vmin`,
    "--y": `${(Math.sin(angle) * reach).toFixed(1)}vmin`,
    "--r": `${((index * 97) % 540) - 270}deg`,
    "--s": `${6 + ((index * 7) % 8)}px`,
    "--d": `${(index * 13) % 160}ms`,
    "--c": index % 3 === 0 ? "var(--color-white)" : "var(--color-gold)",
  } as React.CSSProperties;
});

/**
 * The moment after a ballot is cast: doors close over the form, the trophy
 * spins in, and the picks are read back. "Edit my ballot" returns to the form.
 */
function Ceremony({
  saved,
  onEdit,
  still = false,
}: {
  saved: Saved;
  onEdit: () => void;
  /** A past voter came back: show the screen as it ends, with no entrance. */
  still?: boolean;
}) {
  const edit = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    edit.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEdit();
    };
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onEdit]);

  let letter = 0;
  return (
    <div
      className={`ceremony ${still ? "ceremony-still" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ceremony-title"
    >
      <span className="ceremony-door" data-side="left" aria-hidden />
      <span className="ceremony-door" data-side="right" aria-hidden />
      <span className="ceremony-rays" aria-hidden />
      <span className="ceremony-flash" aria-hidden />
      <span className="ceremony-confetti" aria-hidden>
        {CONFETTI.map((style, index) => (
          <i key={index} style={style} data-bar={index % 4 === 1} />
        ))}
      </span>

      <div className="ceremony-body">
        <div className="ceremony-trophy">
          <Trophy3D className="w-52" spin={still ? undefined : 30} />
        </div>
        <h2
          id="ceremony-title"
          className="title ceremony-title"
          aria-label="Ballot cast"
        >
          {["Ballot", "cast"].map((word) => (
            <span key={word} className="ceremony-word" aria-hidden>
              {[...word].map((character) => (
                <span
                  key={letter}
                  style={{ "--n": letter++ } as React.CSSProperties}
                >
                  {character}
                </span>
              ))}
            </span>
          ))}
        </h2>
        <p className="ceremony-rise mt-3 text-dim">
          {saved.via === "agent"
            ? "Your agent cast it for you"
            : "Your votes are in"}
        </p>
        <ol className="ceremony-picks mt-6">
          {CATEGORIES.map((category, index) => (
            <li
              key={category.id}
              className="ceremony-rise"
              style={{ "--n": index + 1 } as React.CSSProperties}
            >
              <span className="sr-only">{category.title}: </span>
              {category.nominees.find((n) => n.id === saved.picks[category.id])?.name}
            </li>
          ))}
        </ol>
        <button
          ref={edit}
          type="button"
          onClick={onEdit}
          className="cast chamfer title ceremony-rise mt-7 min-h-14 w-full text-2xl"
          style={{ "--n": CATEGORIES.length + 2 } as React.CSSProperties}
        >
          Edit my ballot
        </button>
      </div>
    </div>
  );
}

function Ballot({ ballot }: { ballot: BallotState }) {
  const { draft, pick, saved, error, pending, lastVia } = ballot;
  const total = CATEGORIES.length;
  const done = CATEGORIES.filter((c) => draft[c.id]).length;
  const dirty = !saved || !samePicks(saved.picks, draft);
  const cast = Boolean(saved) && !dirty;

  // Each cast plays the ceremony. An agent's picks land on the tiles first.
  const [ceremony, setCeremony] = useState<false | "cast" | "returning">(false);
  const played = useRef(ballot.casts);
  useEffect(() => {
    if (ballot.casts === played.current) return;
    played.current = ballot.casts;
    navigator.vibrate?.([20, 60, 20, 60, 90]);
    const timer = window.setTimeout(
      () => setCeremony("cast"),
      lastVia === "agent" ? 1700 : 0,
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ballot.casts]);

  // A past voter lands on their cast ballot, with the way in to edit it.
  useEffect(() => {
    if (ballot.returning) setCeremony((current) => current || "returning");
  }, [ballot.returning]);

  /** Back to the form, at the first category, with every pick still selected. */
  const editBallot = useCallback(() => {
    setCeremony(false);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById(`${CATEGORIES[0].id}-title`)
      ?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, []);

  const choose = (category: CategoryId, nominee: string, advance = true) => {
    const first = !draft[category];
    navigator.vibrate?.(12);
    pick(category, nominee);
    if (first && advance) showNextCategory(draft, category);
  };

  /** Arrow keys move through one category's nominees and pick as they go, like radio buttons. */
  const onArrowKey = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    category: CategoryId,
  ) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault();
    const tiles = [
      ...(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
        '[role="radio"]',
      ) ?? []),
    ];
    const next =
      tiles[(tiles.indexOf(event.currentTarget) + step + tiles.length) % tiles.length];
    next.focus();
    // The page stays where the keyboard is: no jump to the next category.
    choose(category, next.value, false);
  };

  const status = pending
    ? ""
    : cast
      ? saved?.via === "agent"
        ? "Your agent cast your ballot."
        : "Ballot cast."
      : `${done} of ${total} picked.`;

  return (
    <main
      className={`mx-auto max-w-xl pb-40 ${lastVia === "agent" ? "by-agent" : ""}`}
    >
      <header className="px-5 pt-14 pb-12 text-center">
        <Trophy3D className="mx-auto w-64" />
        <h1 className="title mt-6 text-[clamp(3.25rem,17vw,5.5rem)]">
          The Agent Awards
        </h1>
        <p className="mx-auto mt-5 max-w-xs text-dim">
          Six categories, one ballot. Tap your picks, or ask your agent to cast
          them for you.
        </p>
      </header>

      {CATEGORIES.map((category, index) => (
        <section
          key={category.id}
          className="px-4 pt-10 pb-6"
          style={{ "--i": index } as React.CSSProperties}
        >
          <h2
            id={`${category.id}-title`}
            className="title scroll-mt-6 text-center text-[clamp(2.25rem,11vw,3.5rem)]"
          >
            {category.title}
          </h2>
          <p className="mt-3 text-center text-dim">{category.subtitle}</p>
          <div className="rule mt-6" aria-hidden>
            <span />
          </div>
          <div
            role="radiogroup"
            aria-labelledby={`${category.id}-title`}
            className="tiles mt-6 grid grid-cols-2 gap-3"
          >
            {category.nominees.map((nominee, position) => {
              const selected = draft[category.id] === nominee.id;
              return (
                <button
                  key={nominee.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  value={nominee.id}
                  tabIndex={selected || (!draft[category.id] && position === 0) ? 0 : -1}
                  onKeyDown={(event) => onArrowKey(event, category.id)}
                  aria-label={`${nominee.name}. ${nominee.by}`}
                  onClick={() => choose(category.id, nominee.id)}
                  className={`tile chamfer ${nominee.art ? "" : "tile-plain"}`}
                >
                  <span className="tile-check">
                    <Check className="size-full" />
                  </span>
                  {nominee.art ? (
                    <span className="tile-art">
                      <NomineeArt art={nominee.art} />
                    </span>
                  ) : null}
                  <span className="tile-text">
                    <span className="tile-name">{nominee.name}</span>
                    <span className="tile-by">{nominee.by}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <div className="fixed inset-x-0 bottom-0 bg-black">
        <div className="mx-auto max-w-xl px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p role="status" className="sr-only">
            {status}
          </p>
          <div className="flex gap-1" aria-hidden>
            {CATEGORIES.map((category) => (
              <span
                key={category.id}
                className="pip"
                data-on={Boolean(draft[category.id])}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={!isComplete(draft) || !dirty || pending}
            data-done={cast}
            onClick={() => {
              if (isComplete(draft)) {
                ballot.submit(draft, "human").catch(() => {});
              }
            }}
            className="cast chamfer title mt-3 min-h-14 w-full text-2xl"
          >
            {pending
              ? "Casting your ballot"
              : cast
                ? saved?.via === "agent"
                  ? "Your agent cast your ballot"
                  : "Ballot cast"
                : !isComplete(draft)
                  ? `${done} of ${total} picked`
                  : saved
                    ? "Update my ballot"
                    : "Cast my ballot"}
          </button>
          {error ? (
            <p role="alert" className="mt-2 text-center text-sm text-alert">
              {error}. Your picks are still here: try again.
            </p>
          ) : cast ? (
            <p className="mt-2 text-center text-sm text-dim">
              Tap a different pick to change your vote.
            </p>
          ) : null}
        </div>
      </div>

      {ceremony && saved ? (
        <Ceremony
          key={ballot.casts}
          saved={saved}
          onEdit={editBallot}
          still={ceremony === "returning"}
        />
      ) : null}
    </main>
  );
}

export default function BallotPage() {
  const ballot = useBallot();
  return (
    <CopilotKitProvider runtimeUrl="/api/copilotkit" enableInspector={false}>
      <BallotTools ballot={ballot} />
      <Ballot ballot={ballot} />
    </CopilotKitProvider>
  );
}
