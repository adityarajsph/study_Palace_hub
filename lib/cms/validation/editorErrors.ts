/** Shared validation error infrastructure for CMS editors.
 *
 * Converts API validation responses into a consistent frontend representation,
 * maps technical paths to human-readable labels, and provides accessible
 * clickable error-to-field navigation.
 */
import type { EventBlock } from "@/lib/cms/events/public";

/** A single validated field problem returned by the server or generated client-side. */
export type FieldProblem = {
  /** Dot-separated path to the field, e.g. "includedServices.0" or "components.2.content.title". */
  path: string[];
  /** Human-readable explanation of what is wrong and how to fix it. */
  message: string;
  /** Stable identifier for the affected module (e.g. "event-fees", "blog-hero", "university-hero"). */
  module?: string;
  /** Stable identifier for the affected component (for array fields). */
  componentId?: string;
  /** Human-readable name of the affected component. */
  componentName?: string;
  /** Index of the affected component (for array position display). */
  componentIndex?: number;
  /** Field label for display. */
  fieldLabel?: string;
  /** Item label for array fields (e.g. "What is included" for includedServices). */
  itemLabel?: string;
  /** Index of the affected array item (1-based for display). */
  itemIndex?: number;
  /** Row index for table fields (1-based). */
  rowIndex?: number;
  /** Column index for table fields (1-based). */
  columnIndex?: number;
  /** Type of validation problem. */
  type: "required" | "invalid" | "invalid-url" | "invalid-number" | "invalid-date" | "duplicate" | "image" | "character-limit" | "conditional" | "server" | "network" | "other";
};

/** Result of normalising raw server validation issues. */
export type NormalisedErrors = {
  /** Map of dot-separated path -> FieldProblem. */
  byPath: Record<string, FieldProblem>;
  /** Ordered list of problems for display. */
  list: FieldProblem[];
  /** Whether any problems exist. */
  hasProblems: boolean;
  /** Total count of actionable problems. */
  count: number;
};

/** Resolve a field path into a human-readable label and location info. */
export function resolveFieldProblem(
  path: string[],
  fields: { label: string; key: string; itemLabel?: string }[],
  componentLabel?: string,
  componentIndex?: number,
): FieldProblem {
  const key = path.at(-1) ?? "field";

  // Determine field label by searching known field specs
  let fieldLabel = fields.find((f) => f.key === key)?.label;
  if (!fieldLabel) {
    // Fallback: convert camelCase/kebab-case to readable label
    fieldLabel = key.replace(/([A-Z])/g, " $1").replace(/^./, (v) => v.toUpperCase());
  }

  // For array fields (e.g. includedServices.0), path[0] is the field name, path[1] is the index
  let itemIndex: number | undefined;
  let itemLabel: string | undefined;
  if (path.length >= 2 && !isNaN(Number(path[path.length - 1]))) {
    itemIndex = Number(path[path.length - 1]) + 1;
    itemLabel = fields.find((f) => f.key === path[0])?.itemLabel ?? path[0];
  }

  const moduleName = componentLabel ?? "Event details";

  return {
    path,
    module: moduleName,
    componentId: undefined,
    componentName: componentLabel,
    componentIndex,
    fieldLabel,
    itemIndex,
    itemLabel,
    rowIndex: undefined,
    columnIndex: undefined,
    type: classifyProblem(fieldLabel, key),
    message: "",
  };
}

/** Classify a validation problem type from the field label and key. */
function classifyProblem(fieldLabel: string, key: string): FieldProblem["type"] {
  const lower = (fieldLabel + " " + key).toLowerCase();
  if (lower.includes("url") || lower.includes("link")) return "invalid-url";
  if (lower.includes("date") || lower.includes("time")) return "invalid-date";
  if (lower.includes("number") || lower.includes("amount") || lower.includes("fee") || lower.includes("price")) return "invalid-number";
  if (lower.includes("image") || lower.includes("photo") || lower.includes("file")) return "image";
  if (lower.includes("duplicate") || lower.includes("already")) return "duplicate";
  if (lower.includes("limit") || lower.includes("max") || lower.includes("characters")) return "character-limit";
  if (key === "slug") return "invalid";
  return "invalid";
}

/** Convert raw server validation issues into normalised field problems. */
export function normaliseIssues(
  issues: Array<{ path: string[]; message: string }> | undefined,
  fields: { label: string; key: string; itemLabel?: string }[],
  componentLabel?: string,
  componentIndex?: number,
): NormalisedErrors {
  const list: FieldProblem[] = (issues ?? []).map((issue) => ({
    ...resolveFieldProblem(issue.path, fields, componentLabel, componentIndex),
    message: issue.message,
  }));
  return {
    byPath: Object.fromEntries(list.map((p) => [p.path.join("."), p])),
    list,
    hasProblems: list.length > 0,
    count: list.length,
  };
}

/** Convert Zod validation issues into normalised field problems. */
export function normaliseZodIssues(
  issues: Array<{ path: (string | number)[]; message: string }>,
  fields: { label: string; key: string; itemLabel?: string }[],
  componentLabel?: string,
  componentIndex?: number,
): NormalisedErrors {
  const normalised = issues.map((issue) => ({
    path: issue.path.map(String),
    message: issue.message,
  }));
  return normaliseIssues(normalised, fields, componentLabel, componentIndex);
}

/** Clear empty/whitespace-only entries from an optional string list before submission. */
export function normaliseStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim() !== "");
}

/** Focus and highlight an editable field given a dot-separated path. */
export function focusField(
  path: string,
  components: EventBlock[],
  navigateToComponent: (id: string) => void,
  navigateToPanel: (panel: string) => void,
): void {
  const parts = path.split(".");
  const first = parts[0];

  // Navigate to the correct component if this is a component field
  if (first === "components" && parts[1]) {
    const component = components[Number(parts[1])];
    if (component) {
      navigateToComponent(component.id);
      navigateToPanel("component");
    }
  } else {
    // Event-level field - navigate to details panel
    navigateToPanel("details");
  }

  // Wait for DOM to mount, then scroll and focus
  window.setTimeout(() => {
    const selector = `[data-event-field-path="${CSS.escape(path)}"]`;
    const wrapper = document.querySelector<HTMLElement>(selector);
    if (wrapper) {
      wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
      const target = wrapper.matches("input,textarea,select,button")
        ? wrapper
        : wrapper.querySelector<HTMLElement>("input,textarea,select,button");
      if (target) {
        target.focus({ preventScroll: true });
        target.classList.add("ring-2", "ring-rose-500", "ring-offset-1");
        setTimeout(() => target.classList.remove("ring-2", "ring-rose-500", "ring-offset-1"), 2000);
      }
    }
  }, 50);
}
