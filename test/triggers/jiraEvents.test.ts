import { beforeEach, expect, test, vi } from "vitest";

const { push, findSprintSheetProjects, requestProjectRefresh } = vi.hoisted(() => ({
  push: vi.fn(),
  findSprintSheetProjects: vi.fn(),
  requestProjectRefresh: vi.fn(),
}));
vi.mock("@forge/events", () => ({
  Queue: class {
    push = push;
  },
}));
vi.mock("../../src/repositories/migrations", () => ({
  ensureMigrated: async () => {},
}));
vi.mock("../../src/repositories/projectRefresh", () => ({
  requestProjectRefresh,
}));
vi.mock("../../src/repositories/sheets", () => ({ findSprintSheetProjects }));

import { handler } from "../../src/triggers/jiraEvents";

beforeEach(() => {
  push.mockReset();
  findSprintSheetProjects.mockReset();
  requestProjectRefresh.mockReset().mockResolvedValue(undefined);
});

test("an issue event queues its project with a delay, one run at a time", async () => {
  await handler({ issue: { fields: { project: { id: "10000" } } } });

  expect(requestProjectRefresh).toHaveBeenCalledExactlyOnceWith("10000");
  expect(requestProjectRefresh).toHaveBeenCalledBefore(push);
  expect(push).toHaveBeenCalledExactlyOnceWith({
    body: { projectId: "10000" },
    delayInSeconds: 10,
    concurrency: { key: "project:10000", limit: 1 },
  });
});

test("a sprint event queues every project with a sheet for it", async () => {
  findSprintSheetProjects.mockResolvedValueOnce(["10000", "10001"]);

  await handler({ sprint: { id: "42" } });

  expect(findSprintSheetProjects).toHaveBeenCalledWith(42);
  expect(push.mock.calls.map(([event]) => event.body.projectId)).toEqual([
    "10000",
    "10001",
  ]);
});

test("an event with no project queues nothing", async () => {
  await handler({});
  expect(requestProjectRefresh).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
});
