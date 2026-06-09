import type { NormalizedSkillDefinition } from "../types.js";

/** Return true if the skill may be shown to the model for implicit activation. */
export function isModelVisibleSkill(definition: NormalizedSkillDefinition): boolean {
  return !definition.disable_model_invocation;
}

/** Return true if the skill should be offered to the user for explicit invocation. */
export function isUserVisibleSkill(definition: NormalizedSkillDefinition): boolean {
  return definition.user_invocable;
}
