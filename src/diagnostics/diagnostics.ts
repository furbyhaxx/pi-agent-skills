import type { SkillDiagnostic } from "../types.js";
export type { SkillDiagnostic } from "../types.js";

/** Parameters accepted by {@link createSkillDiagnostic}. */
export interface CreateSkillDiagnosticOptions extends SkillDiagnostic {}

/**
 * Create an immutable structured skill diagnostic.
 */
export function createSkillDiagnostic(
  options: CreateSkillDiagnosticOptions,
): SkillDiagnostic {
  return Object.freeze({ ...options });
}
