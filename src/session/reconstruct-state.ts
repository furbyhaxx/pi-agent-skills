import { SKILLS_STATE_CUSTOM_ENTRY_TYPE } from "../constants.js";
import { createEmptySkillsBranchState } from "./branch-state.js";
import type { PersistedSkillToolDetails } from "./persist-state.js";
import type { SkillsBranchState } from "../types.js";

/**
 * Reconstruct the latest persisted skill branch state from tool results.
 */
export function reconstructSkillsBranchState(entries: Array<{
  type: string;
  customType?: string;
  data?: { branch_state?: SkillsBranchState };
  message?: {
    role: string;
    toolName?: string;
    details?: PersistedSkillToolDetails;
  };
}>): SkillsBranchState {
  let state: SkillsBranchState = createEmptySkillsBranchState();
  for (const entry of entries) {
    if (entry.type === "custom" && entry.customType === SKILLS_STATE_CUSTOM_ENTRY_TYPE) {
      if (entry.data?.branch_state) {
        state = entry.data.branch_state;
      }
      continue;
    }

    if (entry.type !== "message") continue;
    const message = entry.message;
    if (!message || message.role !== "toolResult" || message.toolName !== "skill") continue;
    if (message.details?.branch_state) {
      state = message.details.branch_state;
    }
  }
  return state;
}
