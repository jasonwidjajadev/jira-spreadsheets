import type {
  Cell,
  RefreshResult,
  RefreshSheetResponse,
  RefreshTarget,
} from "../../shared/api";
import { buildProjectScopedJql, type CountIssues } from "./query";
import { loadSheet, rowToCell, type SheetRepo } from "./sheet";

export type RefreshCell = { ref: string; jql?: string; value?: unknown };

/**
 * Reruns every Jira-backed cell and returns the new counts.
 *
 * @param cells all cells in the sheet
 * @param runQuery returns the count for a JQL query
 * @param rethrow errors that should fail the whole refresh, not one cell
 * @returns one result per Jira-backed cell, ok or with an error message
 * @throws the first error that rethrow says yes to
 */
export const refreshCells = async (
  cells: RefreshTarget[],
  runQuery: (jql: string) => Promise<number>,
  rethrow: (err: unknown) => boolean = () => false,
): Promise<RefreshSheetResponse> => {
  // keep only the Jira-backed cells (the ones with a jql)
  const jiraCells = cells.filter(
    (cell): cell is RefreshTarget => Boolean(cell.jql),
  );

  // run every query at the same time with Promise.allSettled,
  // so one failing query doesn't stop the others
  const settled = await Promise.allSettled(
    jiraCells.map((cell) => runQuery(cell.jql)),
  );

  // e.g. forge's consent error must reach forge, not become a cell error
  for (const result of settled) {
    if (result.status === "rejected" && rethrow(result.reason)) {
      throw result.reason;
    }
  }

  // turn each settled result into
  //   RefreshTarget & { ok: true; count: number }  if it worked
  //   RefreshTarget & { cell, ok: false, error } if it failed
  // the error might not be an Error object, so handle plain strings too
  const results = settled.map((result, i): RefreshResult => {
    const cell = jiraCells[i];

    if (result.status === "fulfilled") {
      return { ...cell, ok: true, count: result.value };
    }

    const error =
      result.reason instanceof Error
        ? result.reason.message
        : String(result.reason);
    return { ...cell, ok: false, error };
  });

  return { results };
};

// row 0 col 0 -> "A1"
const cellRef = (rowIdx: number, colIdx: number) =>
  `${String.fromCharCode(65 + colIdx)}${rowIdx + 1}`;

/**
 * Keeps the jql cells and turns them into what refreshCells wants.
 *
 * @param cells the saved cells from loadSheet
 * @returns one {
  ref: string;
  sheetId: string;
  rowIdx: number;
  colIdx: number;
  jql: string;
  cellVersion: number;
  } per jql cell, e.g. { ref: "A1", ..., jql: "status = Done" }
 */
export const toRefreshCells = (cells: Cell[]): RefreshTarget[] =>
  cells.flatMap((cell) =>
    cell.kind === "jql"
      ? [{
        ref: cellRef(cell.rowIdx, cell.colIdx),
        sheetId: cell.sheetId,
        rowIdx: cell.rowIdx,
        colIdx: cell.colIdx,
        jql: cell.value.jql,
        cellVersion: cell.version,
      }]
      : [],
  );

/**
 * Reruns every jql cell in the project's sheet.
 * each query gets locked to the project the same way runQuery does it
 *
 * @param projectId the project from forge's context
 * @param repo where sheets and cells are stored
 * @param countIssues asks jira for a count, as the viewing user
 * @param rethrow errors that should fail the whole refresh, e.g. consent
 * @returns one result per jql cell, ok or with an error message
 * @throws whatever rethrow says yes to
 */
export const refreshSavedSheet = async (
  projectId: string,
  sheetId: string,
  repo: SheetRepo,
  countIssues: CountIssues,
  rethrow?: (err: unknown) => boolean,
): Promise<RefreshSheetResponse> => {
  const sheet = await repo.findSheet(sheetId);

  if (sheet === null) {
    throw new Error("Sheet not found.");
  }

  const rows = await repo.listCells(sheetId);
  const cells = rows.map((row) => rowToCell(sheetId, row))

  // async so a bad filter fails just that cell instead of the whole refresh
  return refreshCells(
    toRefreshCells(cells),
    async (jql) => countIssues(buildProjectScopedJql(projectId, jql)),
    rethrow,
  );
};
