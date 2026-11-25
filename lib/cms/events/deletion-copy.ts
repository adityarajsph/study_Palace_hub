/**
 * Wording of the permanent Event deletion dialog and its success notice, shared by the Events listing and the Event
 * Builder so both show the same rule. The registration count is the real count shown to the administrator.
 */

/** Confirmation text: the title, the real registration count, the public-site effect and any unsaved edits. */
export function deleteConfirmMessage(title: string, registrations: number, status: string, unsaved: boolean): string {
  const base = registrations > 0
    ? `Are you sure you want to delete "${title}"? This Event has ${registrations} registration${registrations === 1 ? "" : "s"}. The Event and all its associated registration details will be permanently deleted. This action cannot be undone.`
    : `Are you sure you want to delete "${title}"? This action cannot be undone.`;
  const publicNote = status === "published" ? " It will also be removed from the public website." : "";
  const unsavedNote = unsaved ? " Unsaved changes in this editor will also be discarded." : "";
  return base + publicNote + unsavedNote;
}

/** Success notice after a permanent deletion. */
export function deletedNotice(registrationsDeleted: number): string {
  return registrationsDeleted > 0
    ? `Event and ${registrationsDeleted} associated registration${registrationsDeleted === 1 ? "" : "s"} deleted successfully.`
    : "Event deleted successfully.";
}
