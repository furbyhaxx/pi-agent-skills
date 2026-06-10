import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import registerPiAgentSkills from "../index.js";
import { SkillsRuntime } from "./skills-runtime.js";
import { SKILLS_STATE_CUSTOM_ENTRY_TYPE } from "../constants.js";

function makeSkill(root: string, options?: {
  name?: string;
  userInvocable?: boolean;
  body?: string;
  scope?: "project" | "user" | "package" | "temporary" | "unknown";
  source?: string;
  arguments?: string;
}) {
  mkdirSync(root, { recursive: true });
  const entry = join(root, "SKILL.md");
  const name = options?.name ?? "demo";
  writeFileSync(entry, `---
name: ${name}
description: Demo skill
user-invocable: ${options?.userInvocable ?? true}
arguments: ${options?.arguments ?? "name"}
allowed-tools: bash
disallowed-tools: edit
---
${options?.body ?? "# Demo\nHello $name\n!`printf shell`\n"}`);
  return {
    name,
    description: "Demo skill",
    filePath: entry,
    baseDir: root,
    sourceInfo: { path: entry, source: options?.source ?? "test", scope: options?.scope ?? "project", origin: "top-level" },
    disableModelInvocation: false,
  };
}

function makeHarness() {
  const handlers = new Map<string, Function[]>();
  const eventHandlers = new Map<string, Function[]>();
  const commands = new Map<string, { handler: Function }>();
  const tools = new Map<string, any>();
  const customEntries: any[] = [];
  const notifications: string[] = [];
  let activeTools = ["read", "edit"];

  const ctx = {
    cwd: process.cwd(),
    ui: {
      notify(message: string) {
        notifications.push(message);
      },
      addAutocompleteProvider() {},
    },
    sessionManager: {
      getBranch() {
        return customEntries;
      },
    },
    getSystemPromptOptions() {
      return { cwd: process.cwd(), skills: [] };
    },
  };

  const pi = {
    registerTool(tool: any) {
      tools.set(tool.name, tool);
    },
    on(event: string, handler: Function) {
      const list = handlers.get(event) ?? [];
      list.push(handler);
      handlers.set(event, list);
    },
    registerCommand(name: string, command: { handler: Function }) {
      commands.set(name, command);
    },
    getActiveTools() {
      return activeTools;
    },
    getAllTools() {
      return ["read", "edit", "bash", "skill"].map((name) => ({ name, description: name, parameters: {}, sourceInfo: {} }));
    },
    setActiveTools(next: string[]) {
      activeTools = next;
    },
    appendEntry(customType: string, data: unknown) {
      customEntries.push({ type: "custom", customType, data });
    },
    events: {
      emit(channel: string, data: unknown) {
        const list = eventHandlers.get(channel) ?? [];
        for (const handler of list) handler(data);
      },
      on(channel: string, handler: Function) {
        const list = eventHandlers.get(channel) ?? [];
        list.push(handler);
        eventHandlers.set(channel, list);
        return () => undefined;
      },
    },
  } as unknown as ExtensionAPI;

  registerPiAgentSkills(pi);
  return { pi, ctx: ctx as never, handlers, eventHandlers, commands, tools, customEntries, notifications, get activeTools() { return activeTools; } };
}

test("registered runtime activates skills, applies overlays, reinjects context, and deactivates", async () => {
  const root = mkdtempSync(join(tmpdir(), "pi-agent-skills-"));
  const skill = makeSkill(root);
  const harness = makeHarness();

  const before = harness.handlers.get("before_agent_start")![0]!;
  const patched = await before({
    systemPrompt: "<available_skills>\nUse the read tool to load a skill's file when the task matches its description.\n</available_skills>",
    systemPromptOptions: { cwd: process.cwd(), skills: [skill] },
  }, harness.ctx);
  assert.match(patched.systemPrompt, /Use the skill tool to activate a skill/);

  const tool = harness.tools.get("skill");
  const result = await tool.execute("call-1", { action: "activate", name: "demo", arguments_text: "World" }, undefined, undefined, harness.ctx);
  const content = JSON.parse(result.content[0].text);
  assert.equal(content.skill, "demo");
  assert.equal(content.root, root);
  assert.equal(content.entry, join(root, "SKILL.md"));
  assert.ok(content.tree.includes("SKILL.md"));
  assert.match(result.details.branch_state.active.demo.rendered_content, /Hello World\nshell/);
  assert.equal(result.details.action, "activate");
  assert.equal(result.details.skill_name, "demo");
  assert.equal(result.details.success, true);
  assert.equal(result.details.summary, "Successfully loaded skill");
  assert.equal(result.details.root, root);
  assert.equal(result.details.entry, join(root, "SKILL.md"));
  assert.ok(Array.isArray(result.details.tree));
  assert.deepEqual(result.details.active_skills_after, ["demo"]);
  assert.deepEqual([...harness.activeTools].sort(), ["bash", "read", "skill"].sort());
  assert.equal(harness.customEntries.at(-1)?.customType, SKILLS_STATE_CUSTOM_ENTRY_TYPE);

  const context = harness.handlers.get("context")![0]!;
  const injected = await context({ messages: [] }, harness.ctx);
  assert.match(injected.messages[0].content, /<active_skills>/);
  assert.match(injected.messages[1].content, /# Demo\nHello World\nshell/);

  const toolCall = harness.handlers.get("tool_call")![0]!;
  const blocked = await toolCall({ toolName: "edit" }, harness.ctx);
  assert.equal(blocked.block, true);

  const deactivate = await tool.execute("call-2", { action: "deactivate", name: "demo" }, undefined, undefined, harness.ctx);
  assert.deepEqual(JSON.parse(deactivate.content[0].text).active_skills, []);
  assert.equal(deactivate.details.action, "deactivate");
  assert.equal(deactivate.details.skill_name, "demo");
  assert.equal(deactivate.details.success, true);
  assert.equal(deactivate.details.summary, "Skill deactivated");
  assert.deepEqual(deactivate.details.active_skills_after, []);
  assert.deepEqual([...harness.activeTools].sort(), ["edit", "read", "skill"].sort());
});

test("skill tool error details are structured and marked as tool errors", async () => {
  const harness = makeHarness();

  const before = harness.handlers.get("before_agent_start")![0]!;
  await before({ systemPrompt: "", systemPromptOptions: { cwd: process.cwd(), skills: [] } }, harness.ctx);

  const input = { action: "activate", name: "missing", arguments_text: "World" };
  const tool = harness.tools.get("skill");
  const result = await tool.execute("call-error", input, undefined, undefined, harness.ctx);

  assert.equal(result.content[0].text, "Unknown skill 'missing'.");
  assert.equal(result.details.action, "activate");
  assert.equal(result.details.skill_name, "missing");
  assert.equal(result.details.success, false);
  assert.equal(result.details.summary, "Failed to load skill");
  assert.equal(result.details.error_message, "Unknown skill 'missing'.");
  assert.equal(result.details.arguments_text, "World");

  const toolResult = harness.handlers.get("tool_result")![0]!;
  const patch = await toolResult({
    type: "tool_result",
    toolCallId: "call-error",
    toolName: "skill",
    input,
    content: result.content,
    details: result.details,
    isError: false,
  }, harness.ctx);
  assert.deepEqual(patch, { isError: true });
});

test("slash command validates user-invocable and event bus query reports real state", async () => {
  const root = mkdtempSync(join(tmpdir(), "pi-agent-skills-"));
  const skill = makeSkill(root, { userInvocable: false });
  const harness = makeHarness();

  const before = harness.handlers.get("before_agent_start")![0]!;
  await before({ systemPrompt: "", systemPromptOptions: { cwd: process.cwd(), skills: [skill] } }, harness.ctx);

  const input = harness.handlers.get("input")![0]!;
  const handled = await input({ text: "/skill:demo World" }, harness.ctx);
  assert.equal(handled.action, "handled");
  assert.match(harness.notifications.at(-1) ?? "", /not user-invocable/);

  const activationReply = await new Promise<any>((resolve) => {
    harness.pi.events.emit("skills:activate", { name: "demo", arguments_text: "World", reply: resolve });
  });
  assert.equal(activationReply.ok, true);
  assert.deepEqual(activationReply.active_skills, ["demo"]);

  let queried: any;
  harness.pi.events.emit("skills:query-state", { reply: (state: unknown) => { queried = state; } });
  assert.deepEqual(queried.discovered_skills.map((item: { name: string }) => item.name), ["demo"]);
  assert.deepEqual(queried.active_skills.map((item: { name: string }) => item.name), ["demo"]);
  assert.ok(queried.diagnostics.some((item: { kind: string }) => item.kind === "visibility-violation"));

  const deactivationReply = await new Promise<any>((resolve) => {
    harness.pi.events.emit("skills:deactivate", { name: "demo", reply: resolve });
  });
  assert.equal(deactivationReply.ok, true);
  assert.deepEqual(deactivationReply.active_skills, []);
});

test("before_agent_start reapplies persisted active tool overlay after session refresh", async () => {
  const harness = makeHarness();
  harness.customEntries.push({
    type: "custom",
    customType: SKILLS_STATE_CUSTOM_ENTRY_TYPE,
    data: {
      branch_state: {
        active: {
          demo: {
            name: "demo",
            activation_source: "tool",
            arguments_text: "World",
            parsed_arguments: { name: "World" },
            render_mode: "pi",
            rendered_content: "# Demo",
            skill_tree: ["SKILL.md"],
            tree_truncated: false,
            allowed_tools: ["bash"],
            disallowed_tools: ["edit"],
            activation_order: 1,
            root: "/tmp/demo",
            entry: "/tmp/demo/SKILL.md",
          },
        },
        active_order: ["demo"],
        baseline_tools: ["read", "edit"],
        effective_tools: ["read", "bash", "skill"],
      },
    },
  });

  const before = harness.handlers.get("before_agent_start")![0]!;
  await before({ systemPrompt: "", systemPromptOptions: { cwd: process.cwd(), skills: [] } }, harness.ctx);

  assert.deepEqual([...harness.activeTools].sort(), ["bash", "read", "skill"].sort());
});

test("collision diagnostics report the scope-rank winner", () => {
  const root = mkdtempSync(join(tmpdir(), "pi-agent-skills-"));
  const userSkill = makeSkill(join(root, "user"), { scope: "user", source: "user-source" });
  const projectSkill = makeSkill(join(root, "project"), { scope: "project", source: "project-source" });
  const runtime = new SkillsRuntime();

  runtime.reconcileEffectiveSkills([userSkill as never, projectSkill as never]);

  const snapshot = runtime.snapshot();
  assert.deepEqual(snapshot.discovered_skills.map((item) => item.scope), ["project"]);
  const collision = snapshot.diagnostics.find((diagnostic) => diagnostic.kind === "collision");
  assert.ok(collision);
  assert.equal(collision.details?.winner, projectSkill.filePath);
  assert.equal(collision.details?.shadowed, userSkill.filePath);
  assert.match(collision.message, /project-source/);
});

test("activation does not execute shell markers introduced by arguments_text", async () => {
  const root = mkdtempSync(join(tmpdir(), "pi-agent-skills-"));
  const marker = join(root, "argument-shell-ran");
  const skill = makeSkill(root, { body: "# Demo\nHello $ARGUMENTS\n" });
  const harness = makeHarness();

  const before = harness.handlers.get("before_agent_start")![0]!;
  await before({ systemPrompt: "", systemPromptOptions: { cwd: process.cwd(), skills: [skill] } }, harness.ctx);

  const tool = harness.tools.get("skill");
  const argumentText = `!\`touch ${marker} && printf injected\``;
  const result = await tool.execute("call-1", { action: "activate", name: "demo", arguments_text: argumentText }, undefined, undefined, harness.ctx);

  assert.equal(existsSync(marker), false);
  assert.match(result.details.branch_state.active.demo.rendered_content, /!`touch .* && printf injected`/);
});

test("activation surfaces ambiguous argument syntax diagnostics", async () => {
  const root = mkdtempSync(join(tmpdir(), "pi-agent-skills-"));
  const skill = makeSkill(root, { body: "# Demo\nZero $0\nSlice ${@:1}\n" });
  const harness = makeHarness();

  const before = harness.handlers.get("before_agent_start")![0]!;
  await before({ systemPrompt: "", systemPromptOptions: { cwd: process.cwd(), skills: [skill] } }, harness.ctx);

  const tool = harness.tools.get("skill");
  await tool.execute("call-1", { action: "activate", name: "demo", arguments_text: "one two" }, undefined, undefined, harness.ctx);

  let queried: any;
  harness.pi.events.emit("skills:query-state", { reply: (state: unknown) => { queried = state; } });
  const diagnostic = queried.diagnostics.find((item: { kind: string }) => item.kind === "ambiguous-argument-syntax");
  assert.ok(diagnostic);
  assert.equal(diagnostic.skill_name, "demo");
});

test("runtime preserves discovered skills when effective reconciliation is empty", () => {
  const root = mkdtempSync(join(tmpdir(), "pi-agent-skills-"));
  const skill = makeSkill(root);
  const runtime = new SkillsRuntime();

  runtime.reconcileEffectiveSkills([skill as never]);
  assert.deepEqual(runtime.snapshot().discovered_skills.map((item) => item.name), ["demo"]);

  runtime.reconcileEffectiveSkills([]);
  assert.deepEqual(runtime.snapshot().discovered_skills.map((item) => item.name), ["demo"]);
});

test("runtime replaces discovery diagnostics across repeated reconciliation", () => {
  const root = mkdtempSync(join(tmpdir(), "pi-agent-skills-"));
  const badSkill = {
    name: "missing",
    description: "Missing skill",
    filePath: join(root, "missing", "SKILL.md"),
    baseDir: join(root, "missing"),
    sourceInfo: { path: join(root, "missing", "SKILL.md"), source: "test", scope: "project", origin: "top-level" },
    disableModelInvocation: false,
  };
  const runtime = new SkillsRuntime();

  runtime.reconcileEffectiveSkills([badSkill as never]);
  runtime.reconcileEffectiveSkills([badSkill as never]);

  const parseErrors = runtime.snapshot().diagnostics.filter((diagnostic) => diagnostic.kind === "parse-error");
  assert.equal(parseErrors.length, 1);
});
