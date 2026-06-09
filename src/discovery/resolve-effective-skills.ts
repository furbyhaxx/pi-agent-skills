/**
 * Reconcile a provisional registry against Pi's effective discovered skill set.
 *
 * When Pi-effective skills are available, they are authoritative. This helper
 * intentionally chooses one list rather than merging by name so callers can run
 * collision resolution explicitly before replacing the registry.
 */
export function resolveEffectiveSkills<T extends { name: string }>(
  provisional: readonly T[],
  effective: readonly T[],
): T[] {
  return [...(effective.length > 0 ? effective : provisional)];
}
