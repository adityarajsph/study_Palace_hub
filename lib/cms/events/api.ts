/** Shared helpers of the Event admin API routes: identifiers, workflow responses and cache invalidation. */
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/cms/auth";
import type { WorkflowResult } from "@/lib/cms/events/workflow";

export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** Public pages that show Events. Called after every change that can alter what visitors see. */
export function revalidateEventPaths(slugs: Array<string | null | undefined>) {
  revalidatePath("/collections/upcoming-event");
  revalidatePath("/collections/events");
  for (const slug of new Set(slugs.filter((slug): slug is string => Boolean(slug)))) { revalidatePath(`/${slug}`); revalidatePath(`/collections/events/${slug}`); }
}

/** Converts a workflow result into the standard JSON response (errors use the shared apiError shape). */
export function workflowResponse(result: WorkflowResult, afterSuccess?: () => void) {
  if (result.ok === false) return apiError(result.message, result.status, result.issues ? { issues: result.issues } : undefined);
  afterSuccess?.();
  revalidateEventPaths([result.row.slug, result.previousSlug]);
  return NextResponse.json({ data: result.row });
}
