import path from "node:path";

// The crew runs on Omega (@future-agi/omega-core + omega-memory).
// Five agents, each with a memory policy backed by a FileMemoryStore in the
// run directory, so what an agent learned survives a kill/restart.
// Deterministic tool work (rerunning suites, parsing TAP, calling APIs) is
// done by the crew's tools; the Omega agents coordinate each step and record
// it in memory. With OMEGA_MODEL=echo this needs no API key at all; set
// OMEGA_MODEL=ollama:<model> to use a local Ollama instead.
export const CREW = [
  { name: "Scout", role: "Reads SonarQube issues and inventories the test suite." },
  { name: "Hunter", role: "Reruns the suite many times and ranks tests by flaky fail rate." },
  { name: "Fixer", role: "Hands fixes to Tirion headless, or applies labelled deterministic safe fixes." },
  { name: "Verifier", role: "Reruns tests and checks the SonarQube quality gate before merge-ready." },
  { name: "Reporter", role: "Writes the honest one-page Morning Report." },
];

export async function createOmegaCrew({ model, runDir, logger }) {
  let omega;
  try {
    omega = await import("@future-agi/omega-core");
  } catch (err) {
    logger.log("crew", "omega_unavailable", { reason: err.message });
    return { available: false, async announce() { return null; } };
  }
  const memory = new omega.FileMemoryStore(path.join(runDir, "omega-memory.json"));
  const agents = new Map();
  for (const member of CREW) {
    agents.set(member.name, omega.agent({
      name: member.name,
      instructions: `You are ${member.name} in the Night Lantern Crew, a flaky-test hunting team. ${member.role} Be brief and honest; never claim work that did not happen.`,
      model,
      memory: { enabled: true, scopes: ["session"], writeUserMessages: true, writeAssistantMessages: true },
    }));
  }
  logger.log("crew", "omega_ready", { model, agents: CREW.map((c) => c.name).join(",") });
  return {
    available: true,
    // One Omega agent run per crew step: the agent records the step in memory.
    async announce(agentName, message, runId) {
      try {
        const result = await omega.runAgent(agents.get(agentName), message, {
          memory,
          run: { sessionId: runId, userId: "night-lantern-crew" },
        });
        logger.log(agentName, "omega_agent_run", {
          content: String(result.content ?? "").slice(0, 200),
          memoriesWritten: result.memoriesWritten?.length ?? 0,
          memoriesRecalled: result.memoriesRecalled?.length ?? 0,
        });
        return result;
      } catch (err) {
        // A model failure must not kill the shift; tool work continues and
        // the failure is logged honestly.
        logger.log(agentName, "omega_agent_error", { reason: err.message });
        return null;
      }
    },
  };
}
