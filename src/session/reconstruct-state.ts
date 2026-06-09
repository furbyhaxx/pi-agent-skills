import { createEmptySkillsBranchState } from "./branch-state.js";
import type { PersistedSkillToolDetails } from "./persist-state.js";
import type { SkillsBranchState } from "../types.js";

/**
 * Reconstruct the latest persisted skill branch state from tool results.
 */
export function reconstructSkillsBranchState(entries: Array<{
  type: string;
  message?: {
    role: string;
    toolName?: string;
    details?: PersistedSkillToolDetails;
  };
}>): SkillsBranchState {
  let state: SkillsBranchState = createEmptySkillsBranchState();
  for (const entry of entries) {
    if (entry.type !== "message") continue;
    const message = entry.message;
    if (!message || message.role !== "toolResult" || message.toolName !== "skill") continue;
    if (message.details?.branch_state) {
      state = message.details.branch_state;
    }
  }
  return state;
}
