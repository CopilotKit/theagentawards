import {
  BuiltInAgent,
  CopilotRuntime,
  InMemoryAgentRunner,
  createCopilotEndpoint,
} from "@copilotkit/runtime/v2";
import type { BuiltInAgentClassicConfig } from "@copilotkit/runtime/v2";
import { handle } from "hono/vercel";
import { isAdmin } from "@/lib/admin";
import { CATEGORIES } from "@/lib/categories";

const determineModel = (): BuiltInAgentClassicConfig["model"] => {
  const override = process.env.MODEL?.trim();
  if (override) return override as BuiltInAgentClassicConfig["model"];
  if (process.env.ANTHROPIC_API_KEY?.trim()) return "anthropic/claude-opus-4-8";
  return "openai/gpt-6-luna";
};

const analyst = new BuiltInAgent({
  model: determineModel(),
  prompt: `You are the results analyst for "The Agent Awards", a live poll on stage at an AI demo night.
The audience voted from their phones in six categories. Some ballots were cast by hand and some by an agent.

Categories and nominees:
${CATEGORIES.map((c) => `- ${c.title} (id "${c.id}"): ${c.nominees.map((n) => n.name).join("; ")}`).join("\n")}

Rules:
- Always call get_results before you state or render any number. Never invent votes. Copy names and votes from the tool result.
- For one category, pass its id as category. To compare groups of voters, also pass splitBy: "via" for humans against agents, or another category's id to split by what the same voters picked there (for example category "protocol" with splitBy "agent").
- Answer with UI. Render into the "results" target with the render_ui tool, and replace what is there when the question changes.
- Use a Board as the root, with a short title. Put Leaderboard, Breakdown, Stat and HotTake components inside it. For an overview, use one Leaderboard per category.
- Render a WinnerEnvelope only when the user asks to open an envelope or reveal a winner. Make it the only component on the surface. Use Agent of the Year unless the user names another category. Do not name the winner in your text reply: the envelope reveals it.
- Keep text replies to one short sentence. The audience reads the screen, not the chat.`,
});

const runtime = new CopilotRuntime({
  agents: { default: analyst },
  runner: new InMemoryAgentRunner(),
  generativeUI: true,
});

const app = createCopilotEndpoint({ runtime, basePath: "/api/copilotkit" });

const serve = handle(app);

// Reading the runtime's description is open: the ballot page does it to register its tools.
export const GET = serve;

/** Running the agent spends the model key, so only the signed-in admin can. */
export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return Response.json({ error: "Sign in at /admin" }, { status: 401 });
  }
  return serve(request);
}
