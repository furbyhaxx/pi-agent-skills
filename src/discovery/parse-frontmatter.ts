import { parseFrontmatter } from "@earendil-works/pi-coding-agent";

/** Raw frontmatter fields accepted by the runtime. */
export interface RawSkillFrontmatter {
  [key: string]: unknown;
  name?: string;
  description?: string;
  license?: string;
  compatibility?: string;
  metadata?: Record<string, string>;
  "allowed-tools"?: string | string[];
  "disable-model-invocation"?: boolean;
  "user-invocable"?: boolean;
  "argument-hint"?: string;
  arguments?: string | string[];
  when_to_use?: string;
  "disallowed-tools"?: string | string[];
}

/** Parsed `SKILL.md` split into frontmatter + body. */
export interface ParsedSkillMarkdown {
  frontmatter: RawSkillFrontmatter;
  body_markdown: string;
}

/**
 * Parse a skill markdown file into raw frontmatter and body content.
 */
export function parseSkillMarkdown(source: string): ParsedSkillMarkdown {
  const { frontmatter, body } = parseFrontmatter<RawSkillFrontmatter>(source);
  return {
    frontmatter: frontmatter ?? {},
    body_markdown: body.trim(),
  };
}
