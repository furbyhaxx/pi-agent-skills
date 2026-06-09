import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function runShell(command: string, cwd: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync("bash", ["-lc", command], { cwd });
    return stdout.trimEnd();
  } catch (error) {
    const cause = error as { code?: number; stderr?: string; message?: string };
    const stderr = cause.stderr?.trim() ?? cause.message ?? "shell injection failed";
    throw new Error(`shell substitution failed (exit ${cause.code ?? "unknown"}): ${stderr}`);
  }
}

/**
 * Execute shell substitutions once at activation time and return rendered markdown.
 */
export async function renderShellInjectedSkill(options: {
  markdown: string;
  cwd: string;
}): Promise<string> {
  let rendered = options.markdown;

  const inlineMatches = [...rendered.matchAll(/!`([^`]+)`/g)];
  for (const match of inlineMatches) {
    const output = await runShell(match[1]!, options.cwd);
    rendered = rendered.replace(match[0], output);
  }

  const fenceMatches = [...rendered.matchAll(/```!\n([\s\S]*?)\n```/g)];
  for (const match of fenceMatches) {
    const output = await runShell(match[1]!, options.cwd);
    rendered = rendered.replace(match[0], output);
  }

  return rendered;
}
