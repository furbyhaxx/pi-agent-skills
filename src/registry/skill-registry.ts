import type { NormalizedSkillDefinition } from "../types.js";

/**
 * Mutable in-memory registry of normalized discovered skills.
 */
export class SkillRegistry {
  private readonly skills = new Map<string, NormalizedSkillDefinition>();

  replaceAll(definitions: NormalizedSkillDefinition[]): void {
    this.skills.clear();
    for (const definition of definitions) {
      this.skills.set(definition.name, definition);
    }
  }

  get(name: string): NormalizedSkillDefinition | undefined {
    return this.skills.get(name);
  }

  list(): NormalizedSkillDefinition[] {
    return [...this.skills.values()];
  }
}
