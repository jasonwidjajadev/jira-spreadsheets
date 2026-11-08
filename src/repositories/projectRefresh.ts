import { sql } from '@forge/sql';

/**
 * Record a refresh request before enqueueing its worker.
 * @param projectId - the ID of the project
 */
export const requestProjectRefresh = async (
    projectId: string,
  ): Promise<void> => {
    await sql
      .prepare(`
        INSERT INTO projects (
          project_id, refresh_requested_version, refresh_not_before
        )
        VALUES (?, 1, DATE_ADD(CURRENT_TIMESTAMP(3), INTERVAL 10 SECOND))
        ON DUPLICATE KEY UPDATE
          refresh_requested_version = refresh_requested_version + 1,
          refresh_not_before = GREATEST(
            COALESCE(refresh_not_before, VALUES(refresh_not_before)),
            VALUES(refresh_not_before)
          )
      `)
      .bindParams(projectId)
      .execute();
};

/** Return the pending version, or null if the project is already current. */
export const readPendingRefresh = async (
  projectId: string,
): Promise<string | null> => {
  const { rows } = await sql
    .prepare<{ targetVersion: string }>(`
      SELECT CAST(refresh_requested_version AS CHAR) AS targetVersion
      FROM projects
      WHERE project_id = ?
        AND refresh_requested_version > refresh_completed_version
        AND (
          refresh_not_before IS NULL
          OR refresh_not_before <= CURRENT_TIMESTAMP(3)
      )
    `)
    .bindParams(projectId)
    .execute();

  // Keep BIGINT versions as strings to avoid JavaScript precision loss.
  return rows[0]?.targetVersion ?? null;
};

/** Mark only the version captured before refreshing as completed. */
export const completeProjectRefresh = async ( projectId: string, targetVersion: string): Promise<void> => {
  await sql
    .prepare(`
      UPDATE projects
      SET refresh_completed_version =
        GREATEST(refresh_completed_version, CAST(? AS SIGNED))
      WHERE project_id = ?
    `)
    .bindParams(targetVersion, projectId)
    .execute();
}

