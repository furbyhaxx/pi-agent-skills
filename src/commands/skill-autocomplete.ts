import type { AutocompleteItem } from "@earendil-works/pi-tui";
import type { NormalizedSkillDefinition } from "../types.js";

/** Build `/skill:` autocomplete items from user-visible skills. */
export function buildSkillAutocompleteItems(skills: NormalizedSkillDefinition[]): AutocompleteItem[] {
  return skills
    .filter((skill) => skill.user_invocable)
    .map((skill) => ({
      value: `/skill:${skill.name}`,
      label: `/skill:${skill.name}`,
      description: skill.argument_hint
        ? `${skill.argument_hint} — ${skill.description}`
        : skill.description,
    }));
}
