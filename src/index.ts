import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Package entrypoint.
 *
 * Later tasks register the full runtime here. For now, keep the default
 * export stable so the package loads and tests can compile.
 */
export default function registerPiAgentSkills(_pi: ExtensionAPI): void {
  // Wired in later tasks.
}
