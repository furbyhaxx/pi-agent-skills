/** Replace Pi's default read-based skill guidance with skill-tool guidance. */
export function patchSkillGuidance(systemPrompt: string): string {
  const stripped = systemPrompt.replace(
    /Use the read tool to load a skill's file[\s\S]*?<\/available_skills>/m,
    (match) => match.replace(
      "Use the read tool to load a skill's file when the task matches its description.",
      "Use the skill tool to activate a skill when the task matches its description.",
    ),
  );
  return stripped;
}
