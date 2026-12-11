"use client";

import { useEffect, useState, type ComponentProps } from "react";
import {
  CopilotChatWorkSummary,
  CopilotSidebar,
  CopilotSidebarView,
  type CopilotModalHeaderProps,
} from "@copilotkit/react-core/v2";

/*
 * The analyst's chat: a panel that slides in over the right of the stage.
 * The look lives in src/app/chat.css. The slot values below are made once, so
 * the chat's memoised slots keep the same props from one render to the next.
 */

const WELCOME = "Ask about the results";

/** The analyst's mark: a gold diamond on a cut-cornered plate, with an echo of the plate. */
function AnalystMark(props: ComponentProps<"svg">) {
  const plate = "M15 1h34l14 14v34L49 63H15L1 49V15Z";
  return (
    <svg viewBox="0 0 64 64" fill="none" {...props} className="analyst-mark">
      <path className="analyst-echo" d={plate} />
      <path className="analyst-frame" d={plate} />
      <g className="analyst-gem">
        <path className="analyst-gem-ring" d="M32 19 45 32 32 45 19 32Z" />
        <path className="analyst-gem-core" d="M32 26 38 32 32 38 26 32Z" />
      </g>
    </svg>
  );
}

const toggleButton = { openIcon: AnalystMark, closeIcon: AnalystMark };

type HeaderParts = Parameters<NonNullable<CopilotModalHeaderProps["children"]>>[0];

/** The panel's title card: the name in display capitals over a gold rule. */
function renderHeader({ title, closeButton }: HeaderParts) {
  return (
    <header className="analyst-header">
      <div className="analyst-header-row">
        <h2 className="title analyst-title">{title}</h2>
        {closeButton}
      </div>
      <div className="rule analyst-rule" aria-hidden="true">
        <span />
      </div>
    </header>
  );
}

const header = { children: renderHeader };

/** The empty chat: one line, the cues to ask, and the box to type in. */
function Welcome({ input, suggestionView }: ComponentProps<typeof CopilotSidebarView.WelcomeScreen>) {
  return (
    <div className="analyst-welcome">
      <p className="analyst-welcome-line">{WELCOME}</p>
      <div className="analyst-cues">{suggestionView}</div>
      <div className="analyst-welcome-input">{input}</div>
    </div>
  );
}

/** No attachments here: the add button is left out. */
function NoButton() {
  return null;
}

const input = { showDisclaimer: false, addMenuButton: NoButton };

const labels = {
  modalHeaderTitle: "The analyst",
  welcomeMessageText: WELCOME,
  chatInputPlaceholder: "Ask a question",
  chatToggleOpenLabel: "Open the analyst",
  chatToggleCloseLabel: "Close the analyst",
  modalHeaderCloseButtonLabel: "Close the analyst",
  sidebarLabel: "The analyst",
  chatDisclaimerText: "",
};

const seconds = (ms: number) => `${Math.max(1, Math.round(ms / 1000))}s`;

/**
 * The one line for a reply's work: "Working 4s", then "Worked for 9s".
 * A reply is several short runs with a gap after each tool call. The line
 * holds "Working" across those gaps, so it does not flip back and forth.
 */
function WorkSummary({
  isWorking,
  isOpen,
  calls,
  elapsedMs,
  workingSince,
  onClick,
}: ComponentProps<typeof CopilotChatWorkSummary>) {
  const [held, setHeld] = useState(isWorking);
  useEffect(() => {
    if (isWorking) return setHeld(true);
    const release = setTimeout(() => setHeld(false), 1500);
    return () => clearTimeout(release);
  }, [isWorking]);
  const working = isWorking || held;

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!working) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [working]);

  const spent = (elapsedMs ?? 0) + (workingSince === undefined ? 0 : Math.max(0, now - workingSince));
  return (
    <button
      type="button"
      className="analyst-work"
      data-testid="copilot-work-summary"
      data-state={working ? "working" : "done"}
      aria-expanded={!working && isOpen}
      disabled={working}
      onClick={onClick}
    >
      {working ? `Working ${seconds(spent)}` : `Worked for ${seconds(spent)}`}
      {!working && (
        <span className="analyst-work-count">
          {calls.length} {calls.length === 1 ? "tool" : "tools"}
        </span>
      )}
    </button>
  );
}

// One line for all of a reply's work: its thinking and its tool calls fold into "Worked for 9s".
const messageView = { toolCallDisplay: "turn" as const, workSummary: WorkSummary };

export function AnalystChat() {
  return (
    <CopilotSidebar
      defaultOpen={false}
      width={440}
      labels={labels}
      toggleButton={toggleButton}
      header={header}
      welcomeScreen={Welcome}
      input={input}
      messageView={messageView}
      autoScroll="pin-to-send"
    />
  );
}
