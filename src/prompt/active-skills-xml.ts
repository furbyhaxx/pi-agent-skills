/** Render the short active-skill XML prompt summary. */
export function renderActiveSkillsXml(names: string[]): string {
  if (names.length === 0) return "";
  const lines = ["<active_skills>"];
  for (const name of names) {
    lines.push(`  <skill name="${name}" />`);
  }
  lines.push("</active_skills>");
  return lines.join("\n");
}
