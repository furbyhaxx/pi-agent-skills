import { StringEnum } from "@earendil-works/pi-ai";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type, type Static } from "typebox";

import { createPersistedSkillToolDetails } from "../session/persist-state.js";
import {
  buildSkillArgsPreview,
  isSkillRendererDetails,
  parseSkillResultFallback,
  renderSkillResultLines,
  type SkillRendererDetails,
} from "./skill-renderer.js";

const SkillToolParams = Type.Object({
  action: StringEnum(["activate", "deactivate"] as const),
  name: Type.String(),
  arguments_text: Type.Optional(Type.String()),
});

export type SkillToolInput = Static<typeof SkillToolParams>;

type SkillToolDefinition = ToolDefinition<typeof SkillToolParams, unknown>;
type SkillTheme = Parameters<NonNullable<SkillToolDefinition["renderResult"]>>[2];
type SkillToolContent = Array<{ type: string; text?: string }>;

function readSkillRendererDetails(
  details: unknown,
  content: SkillToolContent,
  args: SkillToolInput,
  isError: boolean,
): SkillRendererDetails | undefined {
  if (isSkillRendererDetails(details)) return details;

  const text = content.find((item) => item.type === "text")?.text;
  if (text) {
    const fallback = parseSkillResultFallback(text);
    if (fallback) return fallback;
  }

  if (!isError || !text) return undefined;
  return {
    action: args.action,
    skill_name: args.name,
    success: false,
    summary: args.action === "activate" ? "Failed to load skill" : "Failed to deactivate skill",
    error_message: text,
    ...(args.arguments_text ? { arguments_text: args.arguments_text } : {}),
  };
}

function readSkillToolErrorDetails(error: unknown): SkillRendererDetails | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const details = (error as { skillToolDetails?: unknown }).skillToolDetails;
  return isSkillRendererDetails(details) ? details : undefined;
}

export function isSkillToolErrorDetails(details: unknown): details is SkillRendererDetails {
  return isSkillRendererDetails(details) && details.success === false;
}

function styleSkillResultLine(line: string, success: boolean, theme: SkillTheme, isArgsPreviewLine = false): string {
  if (isArgsPreviewLine) return theme.fg(line.startsWith("⎿ args:") ? "muted" : "dim", line);
  if (line.startsWith("⎿ ")) return theme.fg(success ? "muted" : "error", line);
  if (line.startsWith("Error:")) return theme.fg("error", line);
  if (line === "Files:" || line === "Active skills now:") return theme.fg("accent", line);
  if (line.startsWith("Root:") || line.startsWith("Entry:") || line.startsWith("Arguments:")) return theme.fg("muted", line);
  if (line.includes("•") || line.includes("truncated")) return theme.fg("dim", line);
  return theme.fg("dim", line);
}

/** Build the `skill` tool definition around injected activate/deactivate handlers. */
export function buildSkillToolDefinition(deps: {
  activate: (input: SkillToolInput, ctx: ExtensionContext) => Promise<{ content_text: string; details: unknown }>;
  deactivate: (input: SkillToolInput, ctx: ExtensionContext) => Promise<{ content_text: string; details: unknown }>;
}): SkillToolDefinition {
  return {
    name: "skill",
    label: "Skill",
    description: "Activate or deactivate a loaded Agent Skill by name. Activation returns the skill root, entry path, and a tree of bundled files as JSON.",
    parameters: SkillToolParams,
    async execute(_toolCallId: string, params: SkillToolInput, _signal, _onUpdate, ctx) {
      try {
        const result = params.action === "activate"
          ? await deps.activate(params, ctx)
          : await deps.deactivate(params, ctx);
        return {
          content: [{ type: "text" as const, text: result.content_text }],
          details: result.details,
        };
      } catch (error) {
        const details = readSkillToolErrorDetails(error);
        if (!details) throw error;
        return {
          content: [{ type: "text" as const, text: error instanceof Error ? error.message : String(error) }],
          details,
        };
      }
    },
    renderCall(args, theme, context) {
      const preview = buildSkillArgsPreview(args.arguments_text, 40);
      const dotColor = context.isPartial ? "accent" : context.isError ? "error" : "success";
      const argsText = preview.inline ? theme.fg("muted", `, ${preview.inline}`) : "";
      return new Text(
        `${theme.fg(dotColor, "● ")}${theme.fg("toolTitle", theme.bold("skill"))}(${theme.fg("accent", args.name)}${argsText})`,
        0,
        0,
      );
    },
    renderResult(result, options, theme, context) {
      const structured = readSkillRendererDetails(result.details, result.content, context.args, context.isError);
      if (!structured) {
        const text = result.content.find((item) => item.type === "text");
        return new Text(text?.type === "text" ? text.text : "", 0, 0);
      }

      const lines = renderSkillResultLines(structured, { expanded: options.expanded });
      const argsPreview = buildSkillArgsPreview(structured.arguments_text, 40);
      const argsPreviewLineCount = argsPreview.inline ? 0 : argsPreview.overflowLines.length;
      const rendered = lines
        .map((line, index) => styleSkillResultLine(line, structured.success, theme, index < argsPreviewLineCount))
        .join("\n");
      return new Text(rendered, 0, 0);
    },
  };
}

export { createPersistedSkillToolDetails };
