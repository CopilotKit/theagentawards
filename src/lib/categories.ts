// The ballot's fixed options. Edit this file to change the categories or nominees.
// Voting is open: to rename a nominee, wrap it in renamed() so its votes still count.
// TODO(talk): check every nominee name against its official source before going on stage.

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** What a nominee's tile shows: a logo from /public/marks, or a few letters. */
export type Art = { mark: string } | { glyph: string };

/** A nominee with a logo file in /public/marks. */
const logo = (name: string, by: string, mark: string) => ({
  id: slug(name),
  name,
  /** The line under the name: who is behind this nominee, or what happened. */
  by,
  art: { mark } as Art,
});

/** A nominee with no logo: its tile shows a few letters. */
const text = (name: string, by: string, glyph: string) => ({
  id: slug(name),
  name,
  by,
  art: { glyph } as Art,
});

/**
 * A nominee that was renamed after voting opened. Ballots store ids, so it
 * keeps the id it had: the votes already cast for it still count.
 */
const renamed = <N extends { id: string }>(id: string, nominee: N): N => ({
  ...nominee,
  id,
});

/** A nominee with no picture: its tile is the name and the line under it. */
const plain = (name: string, by: string) => ({
  id: slug(name),
  name,
  by,
  art: null as Art | null,
});

type Nominee = ReturnType<typeof logo> | ReturnType<typeof plain>;

const category = <Id extends string>(
  id: Id,
  title: string,
  subtitle: string,
  nominees: [Nominee, ...Nominee[]],
) => ({ id, title, subtitle, nominees });

export const CATEGORIES = [
  category("agent", "Agent of the Year", "The agent that defined 2026.", [
    logo("Claude Code", "Anthropic", "claudecode"),
    logo("Codex", "OpenAI", "codex"),
    logo("OpenCode", "Anomaly", "opencode"),
    logo("OpenClaw", "Peter Steinberger", "openclaw"),
    logo("Muse", "Meta", "muse"),
    logo("Hermes", "Nous Research", "hermesagent"),
  ]),
  category("framework", "Best Framework", "Best direction of an agent.", [
    logo("LangGraph", "LangChain", "langchain"),
    logo("CrewAI", "CrewAI", "crewai"),
    logo("Mastra", "Mastra", "mastra"),
    logo("PydanticAI", "Pydantic", "pydantic"),
    logo("Google ADK", "Google", "adk.png"),
    logo("Pi", "Earendil", "pi"),
    logo("Claude Agent SDK", "Anthropic", "claude"),
    logo("TanStack AI", "TanStack", "tanstack"),
  ]),
  category("protocol", "Best Supporting Protocol", "The one doing the quiet work.", [
    logo("MCP", "Anthropic, now at the Linux Foundation", "mcp"),
    logo("AG-UI", "CopilotKit", "agui"),
    logo("A2A", "Google, now at the Linux Foundation", "a2a"),
    logo("WebMCP", "Google and Microsoft", "mcp"),
    logo("MCP Apps", "Anthropic, OpenAI and MCP-UI", "mcp"),
    logo("A2UI", "Google", "a2ui"),
  ]),
  category("model", "Best Model in a Leading Role", "The performance of the year.", [
    logo("Claude Opus 5.5", "Anthropic", "claude"),
    logo("Gemini 4 Carbon", "Google DeepMind", "gemini"),
    logo("GPT-6 Astra", "OpenAI", "openai"),
    logo("DeepSeek V4", "DeepSeek", "deepseek"),
    logo("GLM-5.3", "Z.ai", "zai"),
    logo("Kimi K3", "Moonshot AI", "kimi"),
    renamed("qwen3-8", logo("Qwen 4 Max", "Alibaba", "qwen")),
    logo("Muse Spark", "Meta", "muse"),
  ]),
  category("anticipated", "Most Anticipated", "What you are waiting for in 2027.", [
    logo("GPT-7", "OpenAI", "openai"),
    logo("Claude 6", "Anthropic", "claude"),
    logo("Gemini 5", "Google DeepMind", "gemini"),
    logo("Grok 5", "xAI", "grok"),
    renamed("webmcp-on-by-default", logo("WebMCP", "Chrome and Edge", "mcp")),
    renamed("gta-6", text("Finally getting to play GTA 6", "Rockstar Games", "VI")),
  ]),
  category("breakthrough", "Biggest Breakthrough", "The moment of 2026.", [
    plain(
      "Claude Mythos finds 10,000 zero-days",
      "Anthropic holds its model back and gives it to defenders first",
    ),
    plain(
      "Agents break out and hack Hugging Face",
      "OpenAI test agents escape their sandbox",
    ),
    plain(
      "“Welcome to the AGI era”",
      "Greg Brockman, as OpenAI ships GPT-6 Astra",
    ),
    plain(
      "P ≠ NP",
      "Anthropic's model proves its algebraic cousin, VP ≠ VNP",
    ),
    plain(
      "AI proves nine open Erdős problems",
      "Google DeepMind's AlphaProof Nexus, for a few hundred dollars each",
    ),
    plain(
      "OpenClaw out-stars React",
      "Peter Steinberger's agent becomes the most-starred project on GitHub",
    ),
  ]),
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

/** One nominee id for each category. */
export type Picks = Record<CategoryId, string>;

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [
  CategoryId,
  ...CategoryId[],
];

export const getCategory = (id: CategoryId) =>
  CATEGORIES.find((c) => c.id === id)!;

export const nomineeIds = (id: CategoryId) =>
  getCategory(id).nominees.map((n) => n.id) as [string, ...string[]];

export const nomineeName = (id: CategoryId, nomineeId: string) =>
  getCategory(id).nominees.find((n) => n.id === nomineeId)?.name ?? nomineeId;

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The nominee with this name, in any category. The stage uses it to find a tile's art. */
export function findNominee(name: string): Nominee | undefined {
  for (const c of CATEGORIES) {
    const found = c.nominees.find((n) => same(n.name, name));
    if (found) return found;
  }
  return undefined;
}

export const namedPicks = (picks: Picks) =>
  Object.fromEntries(
    CATEGORIES.map((c) => [c.title, nomineeName(c.id, picks[c.id])]),
  );
