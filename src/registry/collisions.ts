import type { NormalizedSkillDefinition } from "../types.js";

const SCOPE_RANK = {
  project: 4,
  user: 3,
  package: 2,
  temporary: 1,
  unknown: 0,
} as const;

/**
 * Resolve duplicate skill names by deterministic scope precedence.
 */
export function resolveSkillCollisions(
  definitions: NormalizedSkillDefinition[],
): NormalizedSkillDefinition[] {
  const winners = new Map<string, NormalizedSkillDefinition>();
  for (const definition of definitions) {
    const current = winners.get(definition.name);
    if (!current) {
      winners.set(definition.name, definition);
      continue;
    }
    if (SCOPE_RANK[definition.scope] > SCOPE_RANK[current.scope]) {
      winners.set(definition.name, definition);
    }
  }
  return [...winners.values()];
}
