import test from "node:test";
import assert from "node:assert/strict";

import { renderActiveSkillsXml } from "./active-skills-xml.js";

test("renderActiveSkillsXml creates a compact XML block", () => {
  const xml = renderActiveSkillsXml(["brainstorming", "foo"]);
  assert.match(xml, /<active_skills>/);
  assert.match(xml, /name="brainstorming"/);
  assert.match(xml, /name="foo"/);
});
