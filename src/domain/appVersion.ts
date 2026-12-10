/** Remembers the build we last reloaded for, so a lagging CDN can never cause a reload loop. */
export const RELOAD_GUARD_KEY = "spaetzle-glas-reloaded-for";

/** Reads the build id from a fetched version.json body; null for anything unexpected. */
export function parseBuildId(body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const buildId = (body as { buildId?: unknown }).buildId;
  return typeof buildId === "string" && buildId.length > 0 ? buildId : null;
}

/**
 * Reload only when the server has a different build than the one running and we have
 * not already reloaded for exactly that build.
 */
export function shouldReloadForBuild(
  runningBuildId: string,
  deployedBuildId: string | null,
  lastReloadedFor: string | null
): boolean {
  if (deployedBuildId === null || deployedBuildId === runningBuildId) {
    return false;
  }
  return deployedBuildId !== lastReloadedFor;
}
