/** Model-visible activation payload returned by the skill tool. */
export interface SkillActivationPayload {
  content_text: string;
}

/**
 * Build compact JSON activation content for the model.
 */
export function buildActivationPayload(options: {
  name: string;
  root: string;
  entry: string;
  tree: string[];
  tree_truncated: boolean;
}): SkillActivationPayload {
  const content = {
    skill: options.name,
    root: options.root,
    entry: options.entry,
    resolve_from: options.root,
    tree: options.tree,
    ...(options.tree_truncated ? { tree_truncated: true } : {}),
  };
  return {
    content_text: JSON.stringify(content, null, 2),
  };
}
