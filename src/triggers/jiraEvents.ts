/**
 * The forge trigger for jira issue, worklog and sprint events.
 * it doesn't refresh anything itself, it only queues the projects,
 * see consumers/projectRefresh.ts for the refresh
 */

import { queueProjectRefresh } from "../clients/queue";
import { ensureMigrated } from "../repositories/migrations";
import { requestProjectRefresh } from "../repositories/projectRefresh";
import { findSprintSheetProjects } from "../repositories/sheets";
import { projectsForEvent, type JiraEvent } from "../services/refresh";

/**
 * Queues a refresh for every project the event touches.
 *
 * @param event the jira event forge sends
 * @throws if the sprint lookup or the queue fails, so forge retries
 */
export const handler = async (event: JiraEvent): Promise<void> => {
  await ensureMigrated();

  const projectIds = await projectsForEvent(
    event,
    findSprintSheetProjects
  );

  for (const projectId of projectIds) {
    await requestProjectRefresh(projectId);
    await queueProjectRefresh(projectId);
  }
};
