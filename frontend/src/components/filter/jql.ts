export type FilterOption = {
  label: string
  // the JQL literal for this option, already quoted where it needs to be
  jql: string
}

export type FilterField = {
  key: string
  label: string
  jqlField: string
  options: FilterOption[]
}

const quoted = (label: string): FilterOption => ({ label, jql: `"${label}"` })

// TODO: these are Jira's default values, swap them for the project's own
// (and add Labels, Sprint and Parent) once the backend can list them
export const FILTER_FIELDS: FilterField[] = [
  {
    key: 'assignee',
    label: 'Assignee',
    jqlField: 'assignee',
    options: [
      { label: 'Current user', jql: 'currentUser()' },
      { label: 'Unassigned', jql: 'EMPTY' },
    ],
  },
  {
    key: 'type',
    label: 'Work type',
    jqlField: 'type',
    options: ['Epic', 'Story', 'Task', 'Bug', 'Subtask'].map(quoted),
  },
  {
    key: 'status',
    label: 'Status',
    // every project has these three categories, whatever its statuses are called
    jqlField: 'statusCategory',
    options: ['To Do', 'In Progress', 'Done'].map(quoted),
  },
  {
    key: 'priority',
    label: 'Priority',
    jqlField: 'priority',
    options: ['Highest', 'High', 'Medium', 'Low', 'Lowest'].map(quoted),
  },
]

// field key -> the JQL literals ticked for that field
export type Selections = Record<string, string[]>

export const countSelections = (selections: Selections) =>
  Object.values(selections).reduce((total, values) => total + values.length, 0)

/**
 * Turns the Basic filters into the JQL Jira would show for them.
 *
 * @returns e.g. `text ~ "login" AND type in ("Bug", "Task")`, or '' with no filters
 */
export const buildJql = (search: string, selections: Selections): string => {
  const clauses: string[] = []

  const text = search.trim()
  if (text) {
    clauses.push(`text ~ "${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)
  }

  for (const field of FILTER_FIELDS) {
    const values = selections[field.key] ?? []
    if (values.length === 1) {
      const operator = values[0] === 'EMPTY' ? 'is' : '='
      clauses.push(`${field.jqlField} ${operator} ${values[0]}`)
    } else if (values.length > 1) {
      clauses.push(`${field.jqlField} in (${values.join(', ')})`)
    }
  }

  return clauses.join(' AND ')
}

/**
 * Catches the mistakes we can spot without Jira's parser.
 * Jira still has the final say when the query runs.
 *
 * @returns an error message, or null if nothing looks wrong
 */
export const checkJql = (jql: string): string | null => {
  let quote: string | null = null
  let depth = 0

  for (let i = 0; i < jql.length; i++) {
    const char = jql[i]
    if (quote) {
      if (char === '\\') i++
      else if (char === quote) quote = null
    } else if (char === '"' || char === "'") {
      quote = char
    } else if (char === '(') {
      depth++
    } else if (char === ')') {
      if (--depth < 0) return "Unexpected ')'."
    }
  }

  if (quote) return `Expecting a closing ${quote} quote.`
  if (depth > 0) return "Expecting ')' before the end of the query."
  return null
}
