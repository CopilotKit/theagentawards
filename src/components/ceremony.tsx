"use client";

import { useEffect, useRef } from "react";
import { CATEGORIES, type CategoryId, type Picks } from "@/lib/categories";
import { Trophy3D } from "./trophy-3d";

type Saved = { picks: Picks; via: "human" | "agent" };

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
export function Ceremony({
  saved,
  onEdit,
  still = false,
}: {
  saved: Saved;
  /** Back to the form: at the given category, or at the first one. */
  onEdit: (category?: CategoryId) => void;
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
        <p className="ceremony-rise ceremony-line">
          {saved.via === "agent"
            ? "Your agent cast it for you"
            : "Your votes are in"}
        </p>

        {/* The card from the envelope: the six picks, engraved in a gold frame. */}
        <div className="ceremony-card ceremony-rise" style={{ "--n": 1 } as React.CSSProperties}>
          <i className="ceremony-gem" data-edge="top" aria-hidden />
          <ol className="ceremony-picks">
            {CATEGORIES.map((category, index) => (
              <li
                key={category.id}
                className="ceremony-rise"
                style={{ "--n": index + 2 } as React.CSSProperties}
              >
                <span className="ceremony-pick">
                  <span className="sr-only">{category.title}: </span>
                  {category.nominees.find((n) => n.id === saved.picks[category.id])?.name}
                </span>
                <button
                  type="button"
                  className="ceremony-change"
                  aria-label={`Change ${category.title}`}
                  onClick={() => onEdit(category.id)}
                >
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden>
                    <path d="M10.6 2.6 13.4 5.4 5.6 13.2 2.4 13.6 2.8 10.4z" />
                    <path d="M9 4.2 11.8 7" />
                  </svg>
                </button>
              </li>
            ))}
          </ol>
          <i className="ceremony-gem" data-edge="bottom" aria-hidden />
        </div>

        <button
          ref={edit}
          type="button"
          onClick={() => onEdit()}
          className="ceremony-edit ceremony-rise title"
          style={{ "--n": CATEGORIES.length + 3 } as React.CSSProperties}
        >
          <span>Edit my ballot</span>
        </button>
      </div>
    </div>
  );
}
