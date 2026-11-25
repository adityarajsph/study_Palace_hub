/** Shared clickable validation error summary for CMS editors.
 *
 * Renders a list of validation errors, each clickable to navigate to the exact
 * field. Designed to be dropped into any editor (Event, Blog, University,
 * Country, Gallery, Website Pages) with minimal configuration.
 */
import { type FieldProblem, normaliseIssues } from "@/lib/cms/validation/editorErrors";

export type ValidationErrorSummaryProps = {
  /** Raw validation issues from the server, e.g. [{ path: ["includedServices", "0"], message: "..." }]. */
  issues: Array<{ path: string[]; message: string }>;
  /** Field definitions for the current context (used to resolve labels). */
  fields: { label: string; key: string; itemLabel?: string }[];
  /** Label for the containing module (e.g. "Event details", "Blog details"). */
  moduleLabel: string;
  /** Optional component label for component-scoped fields. */
  componentLabel?: string;
  /** Optional component index for component-scoped fields. */
  componentIndex?: number;
  /** Callback when a field error is clicked. Receives the dot-separated path. */
  onFieldClick: (path: string) => void;
  /** Optional heading override. */
  heading?: string;
};

export function ValidationErrorSummary(props: ValidationErrorSummaryProps) {
  const { issues, fields, moduleLabel, componentLabel, componentIndex, onFieldClick, heading } = props;
  const normalised = normaliseIssues(issues, fields, componentLabel, componentIndex);

  if (!normalised.hasProblems) return null;

  return (
    <section aria-label="Validation errors" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
      <p className="font-semibold mb-2">
        {heading ?? `Unable to save — ${normalised.count} field${normalised.count === 1 ? "" : "s"} need correction`}
      </p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {normalised.list.map((problem) => (
          <li key={problem.path.join(".")}>
            <button
              type="button"
              onClick={() => onFieldClick(problem.path.join("."))}
              className="text-left underline decoration-rose-400 underline-offset-2 hover:text-rose-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-500"
            >
              {problem.module}: {problem.fieldLabel}{problem.itemIndex != null ? ` — Item ${problem.itemIndex}` : ""}{problem.rowIndex != null ? ` — Row ${problem.rowIndex}` : ""}{problem.columnIndex != null ? ` — Column ${problem.columnIndex}` : ""}
            </button>
            <p className="text-[11px] text-rose-700 ml-5 mt-0.5">{problem.message}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
