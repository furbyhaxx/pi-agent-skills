import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SHELL_TIMEOUT_MS = 30_000;
const SHELL_MAX_BUFFER_BYTES = 5 * 1024 * 1024;

type ShellError = {
  code?: number | string;
  stderr?: string | Buffer;
  message?: string;
  signal?: NodeJS.Signals;
  killed?: boolean;
};

function stringifyOutput(output: string | Buffer | undefined): string | undefined {
  return typeof output === "string" ? output : output?.toString();
}

async function runShell(command: string, cwd: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync("bash", ["-lc", command], {
      cwd,
      timeout: SHELL_TIMEOUT_MS,
      maxBuffer: SHELL_MAX_BUFFER_BYTES,
    });
    return stdout.trimEnd();
  } catch (error) {
    const cause = error as ShellError;
    const message = cause.message ?? "shell injection failed";

    if (cause.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" || message.includes("maxBuffer")) {
      throw new Error(
        `shell substitution exceeded maxBuffer ${SHELL_MAX_BUFFER_BYTES} bytes for command ${JSON.stringify(command)}: ${message}`,
      );
    }

    if (cause.killed || cause.signal === "SIGTERM" || message.includes("timed out")) {
      throw new Error(
        `shell substitution timed out after ${SHELL_TIMEOUT_MS}ms for command ${JSON.stringify(command)}: ${message}`,
      );
    }

    const stderr = stringifyOutput(cause.stderr)?.trim() || message;
    throw new Error(
      `shell substitution failed for command ${JSON.stringify(command)} (exit ${cause.code ?? "unknown"}): ${stderr}`,
    );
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
    rendered = rendered.replace(match[0], () => output);
  }

  const fenceMatches = [...rendered.matchAll(/```!\n([\s\S]*?)\n```/g)];
  for (const match of fenceMatches) {
    const output = await runShell(match[1]!, options.cwd);
    rendered = rendered.replace(match[0], () => output);
  }

  return rendered;
}
