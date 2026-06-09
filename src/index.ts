import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { patchSkillGuidance } from "./prompt/patch-skill-guidance.js";
import { buildSkillToolDefinition } from "./tools/skill-tool.js";

/**
 * Package entrypoint.
 */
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
}
