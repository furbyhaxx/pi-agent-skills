import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { SkillDiagnostic } from "../types.js";

/** Emit a `skills:state-changed` event. */
export function emitSkillsStateChanged(
  pi: ExtensionAPI,
  payload: {
    discovered_skills: Array<{ name: string; user_invocable: boolean; disable_model_invocation: boolean; source: string; scope: string }>;
    active_skills: Array<{ name: string; arguments_text?: string; activation_source: string; activation_order: number; allowed_tools: string[]; disallowed_tools: string[] }>;
    effective_tools: string[];
    diagnostics: SkillDiagnostic[];
    last_action: { action: "activate" | "deactivate"; name: string; source: string };
  },
): void {
  pi.events.emit("skills:state-changed", payload);
}
