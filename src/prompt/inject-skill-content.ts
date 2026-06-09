import type { SkillsBranchState } from "../types.js";
import { renderActiveSkillsXml } from "./active-skills-xml.js";

/** Build plain-text context messages for active skills. */
export function buildInjectedSkillContext(branchState: SkillsBranchState): string[] {
  const injected: string[] = [];
  const ordered = branchState.active_order
    .map((name) => branchState.active[name])
    .filter(Boolean);

  if (ordered.length > 0) {
    injected.push(renderActiveSkillsXml(ordered.map((item) => item.name)));
  }

  for (const item of ordered) {
    injected.push(item.rendered_content);
  }

  return injected;
}
