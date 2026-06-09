import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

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
}
