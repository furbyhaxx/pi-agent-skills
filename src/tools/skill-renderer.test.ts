import test from "node:test";
import assert from "node:assert/strict";

import {
  buildSkillArgsPreview,
  buildSkillTreeLines,
  parseSkillResultFallback,
  renderSkillCallText,
  renderSkillResultLines,
} from "./skill-renderer.js";
import { buildSkillToolDefinition } from "./skill-tool.js";

test("buildSkillArgsPreview keeps short single-line args inline", () => {
  const preview = buildSkillArgsPreview("foo bar", 40);
  assert.deepEqual(preview, {
    inline: "foo bar",
    overflowLines: [],
  });
});

test("buildSkillArgsPreview moves multiline args to overflow lines", () => {
  const preview = buildSkillArgsPreview("first line\nsecond line", 20);
  assert.equal(preview.inline, undefined);
  assert.deepEqual(preview.overflowLines, [
    "args: first line",
    "second line",
  ]);
});

test("buildSkillArgsPreview moves long args to a truncated overflow line", () => {
  const preview = buildSkillArgsPreview("abcdefghijklmnopqrstuvwxyz", 10);
  assert.equal(preview.inline, undefined);
  assert.deepEqual(preview.overflowLines, ["args: abcdefghi…"]);
});

test("buildSkillTreeLines renders a tree-style hierarchy from flat paths", () => {
  const lines = buildSkillTreeLines([
    "references/events-reference.md",
    "SKILL.md",
    "references/deep/topic.md",
    "README.md",
    "references/config-and-paths.md",
  ]);

  assert.deepEqual(lines, [
    "• README.md",
    "• SKILL.md",
    "• references/",
    "  • config-and-paths.md",
    "  • deep/",
    "    • topic.md",
    "  • events-reference.md",
  ]);
});

test("parseSkillResultFallback parses JSON content from legacy activation output", () => {
  const fallback = parseSkillResultFallback(`{
  "skill": "demo",
  "root": "/tmp/demo",
  "entry": "/tmp/demo/SKILL.md",
  "resolve_from": "/tmp/demo",
  "tree": ["SKILL.md"]
}`);

  assert.equal(fallback?.action, "activate");
  assert.equal(fallback?.skill_name, "demo");
  assert.equal(fallback?.root, "/tmp/demo");
  assert.deepEqual(fallback?.tree, ["SKILL.md"]);
});

test("parseSkillResultFallback parses JSON content from legacy deactivation output", () => {
  const fallback = parseSkillResultFallback(`{
  "skill": "demo",
  "active": false,
  "active_skills": ["other"]
}`);

  assert.equal(fallback?.action, "deactivate");
  assert.equal(fallback?.skill_name, "demo");
  assert.deepEqual(fallback?.active_skills_after, ["other"]);
});

test("renderSkillCallText keeps short args inline", () => {
  const text = renderSkillCallText({
    name: "extending-pi-agent",
    arguments_text: "foo bar",
  });
  assert.equal(text, "skill(extending-pi-agent, foo bar)");
});

test("renderSkillCallText omits long args from the call line", () => {
  const text = renderSkillCallText({
    name: "extending-pi-agent",
    arguments_text: "a".repeat(41),
  });
  assert.equal(text, "skill(extending-pi-agent)");
});

test("renderSkillResultLines formats collapsed activation success", () => {
  const lines = renderSkillResultLines({
    action: "activate",
    skill_name: "demo",
    success: true,
    summary: "Successfully loaded skill",
  }, { expanded: false });

  assert.deepEqual(lines, ["⎿ Successfully loaded skill"]);
});

test("renderSkillResultLines formats collapsed long args preview", () => {
  const lines = renderSkillResultLines({
    action: "activate",
    skill_name: "demo",
    success: true,
    summary: "Successfully loaded skill",
    arguments_text: "a".repeat(41),
  }, { expanded: false });

  assert.deepEqual(lines, ["⎿ args: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa…", "⎿ Successfully loaded skill"]);
});

test("renderSkillResultLines formats expanded activation metadata and tree", () => {
  const lines = renderSkillResultLines({
    action: "activate",
    skill_name: "extending-pi-agent",
    success: true,
    summary: "Successfully loaded skill",
    root: "/tmp/demo",
    entry: "/tmp/demo/SKILL.md",
    tree: [
      "README.md",
      "references/config-and-paths.md",
    ],
    tree_truncated: false,
    active_skills_after: ["extending-pi-agent"],
  }, { expanded: true });

  assert.ok(lines.some((line) => line.includes("Successfully loaded skill")));
  assert.ok(lines.some((line) => line.includes("Root:")));
  assert.ok(lines.some((line) => line.includes("Files:")));
  assert.ok(lines.some((line) => line.includes("references/")));
  assert.deepEqual(lines.slice(-2), ["Active skills now:", "  • extending-pi-agent"]);
});

test("renderSkillResultLines formats expanded deactivation state", () => {
  const lines = renderSkillResultLines({
    action: "deactivate",
    skill_name: "demo",
    success: true,
    summary: "Skill deactivated",
    active_skills_after: ["other"],
  }, { expanded: true });

  assert.deepEqual(lines, [
    "⎿ Skill deactivated",
    "",
    "Active skills now:",
    "  • other",
  ]);
});

test("renderSkillResultLines formats expanded errors", () => {
  const lines = renderSkillResultLines({
    action: "activate",
    skill_name: "demo",
    success: false,
    summary: "Failed to load skill",
    error_message: "Unknown skill 'demo'.",
  }, { expanded: true });

  assert.deepEqual(lines, [
    "⎿ Failed to load skill",
    "",
    "Error: Unknown skill 'demo'.",
  ]);
});

test("skill renderResult keeps error args preview muted and summary red", () => {
  const styleCalls: Array<{ color: string; text: string }> = [];
  const theme = {
    fg(color: string, text: string) {
      styleCalls.push({ color, text });
      return `<${color}>${text}</${color}>`;
    },
    bold(text: string) {
      return text;
    },
  } as any;
  const tool = buildSkillToolDefinition({
    activate: async () => ({ content_text: "", details: undefined }),
    deactivate: async () => ({ content_text: "", details: undefined }),
  });

  tool.renderResult!(
    {
      content: [{ type: "text", text: "Unknown skill 'demo'." }],
      details: {
        action: "activate",
        skill_name: "demo",
        success: false,
        summary: "Failed to load skill",
        error_message: "Unknown skill 'demo'.",
        arguments_text: "first line\nsecond line",
      },
    },
    { expanded: false, isPartial: false },
    theme,
    {
      args: { action: "activate", name: "demo", arguments_text: "first line\nsecond line" },
      isError: true,
      isPartial: false,
    } as any,
  );

  assert.deepEqual(styleCalls, [
    { color: "muted", text: "⎿ args: first line" },
    { color: "dim", text: "⎿ second line" },
    { color: "error", text: "⎿ Failed to load skill" },
  ]);
});
