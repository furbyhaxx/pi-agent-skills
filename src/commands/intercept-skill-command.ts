/** Parse `/skill:name args...` into `{ name, arguments_text }`. */
export function parseSkillSlashCommand(text: string): { name: string; arguments_text?: string } | null {
  const match = text.match(/^\/skill:([^\s]+)(?:\s+(.*))?$/);
  if (!match) return null;
  return {
    name: match[1]!,
    arguments_text: match[2] || undefined,
  };
}
