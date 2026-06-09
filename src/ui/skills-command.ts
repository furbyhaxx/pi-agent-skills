import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import type { SkillDiagnostic } from "../types.js";

/** Render a compact `/skills` status summary. */
export async function showSkillsStatus(
  ctx: ExtensionCommandContext,
  options: {
    discovered_skill_names: string[];
    active_skill_names: string[];
    effective_tools: string[];
    diagnostics: SkillDiagnostic[];
  },
): Promise<void> {
  const lines = [
    `Discovered skills: ${options.discovered_skill_names.join(", ") || "(none)"}`,
    `Active skills: ${options.active_skill_names.join(", ") || "(none)"}`,
    `Effective tools: ${options.effective_tools.join(", ") || "(none)"}`,
    `Diagnostics: ${options.diagnostics.length}`,
  ];
  ctx.ui.notify(lines.join("\n"), "info");
}
