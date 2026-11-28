/**
 * Scheduled publishing switch. Deferred for the current release: unless SCHEDULED_PUBLISHING_ENABLED is exactly "true",
 * no new schedules can be created and the internal scheduler endpoints (blog, event) answer 404, before any secret
 * is checked. Scheduling code, columns and existing schedule rows are kept for future activation (see
 * docs/production-readiness-audit/SCHEDULING-DEFERRED.md).
 */
export const SCHEDULING_DISABLED_MESSAGE = "Scheduled publishing is not available in this release. Publish the revision manually.";

export function scheduledPublishingEnabled(): boolean {
  return process.env.SCHEDULED_PUBLISHING_ENABLED === "true";
}
