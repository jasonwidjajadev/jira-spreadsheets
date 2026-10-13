// Mirrored in frontend/src/filter/types.ts

export const FILTER_FIELDS = [
  "parent",
  "assignee",
  "status",
  "type",
  "labels",
  "priority",
  "reporter",
  "component",
  "fixVersion",
] as const;

export type FilterField = (typeof FILTER_FIELDS)[number];

export type FilterOption = {
  // what goes in the JQL, e.g. a status name, an accountId or an issue key
  value: string;
  // what the user sees
  label: string;
  // statuses only: Jira's status category key (new, indeterminate, done)
  category?: string;
};

export type GetFilterOptionsRequest = {
  field: FilterField;
  // search text, only used by the user and parent fields
  query?: string;
};

export type GetFilterOptionsResponse = {
  options: FilterOption[];
};
