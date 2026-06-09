import type { Skill } from "@earendil-works/pi-coding-agent";
import { dirname } from "node:path";

import type { NormalizedSkillDefinition } from "../types.js";
import type { RawSkillFrontmatter } from "./parse-frontmatter.js";

function splitToolList(input: string | string[] | undefined): string[] {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map((item) => item.trim()).filter(Boolean);
  }
  return input
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitArgumentList(input: string | string[] | undefined): string[] {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map((item) => item.trim()).filter(Boolean);
  }
  return input
    .split(/\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Normalize a Pi skill record and parsed markdown into the runtime definition shape.
 */
export function normalizeSkillDefinition(
  skill: Skill,
  parsed: { frontmatter: RawSkillFrontmatter; body_markdown: string },
): NormalizedSkillDefinition {
  const fm = parsed.frontmatter;
  return {
    name: skill.name,
    description: skill.description,
    when_to_use: typeof fm.when_to_use === "string" ? fm.when_to_use : undefined,
    location: skill.filePath,
    base_dir: skill.baseDir ?? dirname(skill.filePath),
    source: skill.sourceInfo.source,
    scope: skill.sourceInfo.scope ?? "unknown",
    disable_model_invocation: Boolean(fm["disable-model-invocation"]),
    user_invocable: fm["user-invocable"] !== false,
    argument_hint:
      typeof fm["argument-hint"] === "string" ? fm["argument-hint"] : undefined,
    arguments: splitArgumentList(fm.arguments),
    allowed_tools: splitToolList(fm["allowed-tools"]),
    disallowed_tools: splitToolList(fm["disallowed-tools"]),
    compatibility: typeof fm.compatibility === "string" ? fm.compatibility : undefined,
    license: typeof fm.license === "string" ? fm.license : undefined,
    metadata: fm.metadata ?? {},
    body_markdown: parsed.body_markdown.trim(),
  };
}
