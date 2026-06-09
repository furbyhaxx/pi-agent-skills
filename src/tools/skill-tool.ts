import { StringEnum } from "@earendil-works/pi-ai";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";

import { createPersistedSkillToolDetails } from "../session/persist-state.js";

const SkillToolParams = Type.Object({
  action: StringEnum(["activate", "deactivate"] as const),
  name: Type.String(),
  arguments_text: Type.Optional(Type.String()),
});

export type SkillToolInput = Static<typeof SkillToolParams>;

/** Build the `skill` tool definition around injected activate/deactivate handlers. */
export function buildSkillToolDefinition(deps: {
  activate: (input: SkillToolInput, ctx: ExtensionContext) => Promise<{ content_text: string; details: unknown }>;
  deactivate: (input: SkillToolInput, ctx: ExtensionContext) => Promise<{ content_text: string; details: unknown }>;
}): ToolDefinition<typeof SkillToolParams, unknown> {
  return {
    name: "skill",
    label: "Skill",
    description: "Activate or deactivate a loaded Agent Skill by name. Activation returns the skill root, entry path, and a tree of bundled files as JSON.",
    parameters: SkillToolParams,
    async execute(_toolCallId: string, params: SkillToolInput, _signal, _onUpdate, ctx) {
      const result = params.action === "activate"
        ? await deps.activate(params, ctx)
        : await deps.deactivate(params, ctx);
      return {
        content: [{ type: "text" as const, text: result.content_text }],
        details: result.details,
      };
    },
  };
}

export { createPersistedSkillToolDetails };
