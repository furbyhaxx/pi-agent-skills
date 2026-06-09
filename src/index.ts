import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { parseSkillSlashCommand } from "./commands/intercept-skill-command.js";
import { patchSkillGuidance } from "./prompt/patch-skill-guidance.js";
import { buildSkillToolDefinition } from "./tools/skill-tool.js";
import { showSkillsStatus } from "./ui/skills-command.js";

export default function registerPiAgentSkills(pi: ExtensionAPI): void {
  pi.registerTool(
    buildSkillToolDefinition({
      async activate() {
        return { content_text: "{}", details: {} };
      },
      async deactivate() {
        return { content_text: "{}", details: {} };
      },
    }),
  );

  pi.on("before_agent_start", async (event) => ({
    systemPrompt: patchSkillGuidance(event.systemPrompt),
  }));

  pi.on("input", async (event, ctx) => {
    const parsed = parseSkillSlashCommand(event.text);
    if (!parsed) return { action: "continue" as const };
    ctx.ui.notify(`TODO activate ${parsed.name}`, "info");
    return { action: "handled" as const };
  });

  pi.registerCommand("skills", {
    description: "Show discovered skills, active skills, effective tools, and diagnostics",
    handler: async (_args, ctx) => {
      await showSkillsStatus(ctx, {
        discovered_skill_names: [],
        active_skill_names: [],
        effective_tools: [],
        diagnostics: [],
      });
    },
  });
}
