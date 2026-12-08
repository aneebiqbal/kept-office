/**
 * Task detail pages only need an update action for task states that can still
 * receive one. Completed tasks are closed to new updates, but an existing
 * update from today may still be edited by its author (or a manager).
 */
export function canShowTaskUpdateAction(status: string, canEditTodayUpdate: boolean): boolean {
  return (
    status === "active" ||
    status === "blocked" ||
    status === "planned" ||
    (status === "completed" && canEditTodayUpdate)
  );
}
