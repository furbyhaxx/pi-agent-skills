import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

import { parseSkillSlashCommand } from "./commands/intercept-skill-command.js";
import { patchSkillGuidance } from "./prompt/patch-skill-guidance.js";
import { SkillsRuntime, readQueryStatePayload, readSkillEventPayload } from "./runtime/skills-runtime.js";
import { buildSkillToolDefinition, isSkillToolErrorDetails } from "./tools/skill-tool.js";
import { showSkillsStatus } from "./ui/skills-command.js";

export default function registerPiAgentSkills(pi: ExtensionAPI): void {
  const runtime = new SkillsRuntime();
  let lastContext: ExtensionContext | undefined;

  pi.registerTool(
    buildSkillToolDefinition({
      async activate(input, ctx) {
        lastContext = ctx;
        return runtime.activate({
          pi,
          ctx,
          name: input.name,
          arguments_text: input.arguments_text,
          activation_source: "tool",
          enforce_model_invocation: true,
        });
      },
      async deactivate(input, ctx) {
        lastContext = ctx;
        return runtime.deactivate({ pi, ctx, name: input.name });
      },
    }),
  );

  pi.on("session_start", async (_event, ctx) => {
    lastContext = ctx;
    runtime.bootstrap(ctx);
    const restored = runtime.refreshFromSession(ctx);
    if (restored.active_order.length > 0) runtime.applyTools(pi);
    runtime.installAutocomplete(ctx);
  });

  pi.on("before_agent_start", async (event, ctx) => {
    lastContext = ctx;
    runtime.reconcileEffectiveSkills(event.systemPromptOptions.skills);
    const restored = runtime.refreshFromSession(ctx);
    if (restored.active_order.length > 0) runtime.applyTools(pi);
    return {
      systemPrompt: patchSkillGuidance(event.systemPrompt),
    };
  });

  pi.on("context", async (event, ctx) => {
    lastContext = ctx;
    const messages = runtime.injectContext(ctx, event.messages);
    return messages ? { messages } : undefined;
  });

  pi.on("tool_call", async (event, ctx) => {
    lastContext = ctx;
    const reason = runtime.blockDisallowedTool(ctx, event.toolName);
    return reason ? { block: true, reason } : undefined;
  });

  pi.on("tool_result", async (event) => {
    if (event.toolName !== "skill" || event.isError || !isSkillToolErrorDetails(event.details)) return undefined;
    return { isError: true };
  });

  pi.on("input", async (event, ctx) => {
    lastContext = ctx;
    const parsed = parseSkillSlashCommand(event.text);
    if (!parsed) return { action: "continue" as const };
    try {
      await runtime.activate({
        pi,
        ctx,
        name: parsed.name,
        arguments_text: parsed.arguments_text,
        activation_source: "slash",
        enforce_user_invocable: true,
      });
      ctx.ui.notify(`Activated skill: ${parsed.name}`, "info");
    } catch (error) {
      ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
    }
    return { action: "handled" as const };
  });

  pi.registerCommand("skills", {
    description: "Show discovered skills, active skills, effective tools, and diagnostics",
    handler: async (_args, ctx) => {
      lastContext = ctx;
      runtime.bootstrap(ctx);
      runtime.reconcileEffectiveSkills(ctx.getSystemPromptOptions().skills);
      runtime.refreshFromSession(ctx);
      const snapshot = runtime.snapshot();
      await showSkillsStatus(ctx, {
        discovered_skill_names: snapshot.discovered_skills.map((skill) => skill.name),
        active_skill_names: snapshot.active_skills.map((skill) => skill.name),
        effective_tools: snapshot.effective_tools,
        diagnostics: snapshot.diagnostics,
      });
    },
  });

  pi.events.on("skills:activate", (data) => {
    const payload = readSkillEventPayload(data);
    if (!payload) return;
    void runtime.activate({
      pi,
      ctx: getEventContext(lastContext),
      name: payload.name,
      arguments_text: payload.arguments_text,
      activation_source: "event",
      event_source: payload.source ?? "extension",
    }).then(
      () => payload.reply?.({ ok: true, active_skills: runtime.getState().active_order }),
      (error) => payload.reply?.({ ok: false, error: error instanceof Error ? error.message : String(error), active_skills: runtime.getState().active_order }),
    );
  });

  pi.events.on("skills:deactivate", (data) => {
    const payload = readSkillEventPayload(data);
    if (!payload) return;
    void runtime.deactivate({
      pi,
      ctx: getEventContext(lastContext),
      name: payload.name,
      event_source: payload.source ?? "extension",
    }).then(
      () => payload.reply?.({ ok: true, active_skills: runtime.getState().active_order }),
      (error) => payload.reply?.({ ok: false, error: error instanceof Error ? error.message : String(error), active_skills: runtime.getState().active_order }),
    );
  });

  pi.events.on("skills:query-state", (data) => {
    const payload = readQueryStatePayload(data);
    if (!payload) return;
    runtime.handleQueryState(payload.reply);
  });
}

function getEventContext(lastContext: ExtensionContext | undefined): ExtensionContext {
  if (lastContext) return lastContext;
  return {
    ui: {
      addAutocompleteProvider() {},
      notify() {},
    },
    cwd: process.cwd(),
    sessionManager: {
      getBranch() {
        return [];
      },
    },
  } as unknown as ExtensionContext;
}
