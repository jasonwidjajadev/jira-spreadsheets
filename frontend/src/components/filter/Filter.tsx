import { useEffect, useRef, useState } from 'react'
import Button from '@atlaskit/button/default/button'
import CheckMarkIcon from '@atlaskit/icon/core/check-mark'
import ChevronRightIcon from '@atlaskit/icon/core/chevron-right'
import FilterIcon from '@atlaskit/icon/core/filter'
import LinkExternalIcon from '@atlaskit/icon/core/link-external'
import SearchIcon from '@atlaskit/icon/core/search'
import StatusErrorIcon from '@atlaskit/icon/core/status-error'
import {
  FILTER_FIELDS,
  buildJql,
  checkJql,
  countSelections,
  type FilterField,
  type Selections,
} from './jql'
import './Filter.css'

const JQL_HELP_URL =
  'https://support.atlassian.com/jira-software-cloud/docs/use-advanced-search-with-jira-query-language-jql/'

type Mode = 'basic' | 'jql'

type FilterProps = {
  // called with the JQL to filter by, '' when the filter is cleared
  onChange?: (jql: string) => void
}

type FieldOptionsProps = {
  field: FilterField
  selected: string[]
  onToggle: (value: string) => void
}

function FieldOptions({ field, selected, onToggle }: FieldOptionsProps) {
  const [query, setQuery] = useState('')
  const options = field.options.filter((option) =>
    option.label.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <div className='filterOptions'>
      <div className='filterInput'>
        <SearchIcon label='' size='small' />
        <input
          type='text'
          value={query}
          placeholder={`Search ${field.label.toLowerCase()}`}
          aria-label={`Search ${field.label.toLowerCase()}`}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {options.map((option) => (
        <label key={option.jql} className='filterOption'>
          <input
            type='checkbox'
            checked={selected.includes(option.jql)}
            onChange={() => onToggle(option.jql)}
          />
          {option.label}
        </label>
      ))}

      {options.length === 0 && <p className='filterEmpty'>No matches</p>}
    </div>
  )
}

function Filter({ onChange }: FilterProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('basic')
  const [search, setSearch] = useState('')
  const [selections, setSelections] = useState<Selections>({})
  const [activeField, setActiveField] = useState(FILTER_FIELDS[0].key)
  // what is in the JQL editor, which isnt applied until the user searches
  const [draft, setDraft] = useState('')
  const [applied, setApplied] = useState('')
  const [error, setError] = useState<string | null>(null)

  const rootRef = useRef<HTMLDivElement>(null)

  // close on a click outside or on escape, like a Jira popup
  useEffect(() => {
    if (!isOpen) return

    const onMouseDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setIsOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  const basicJql = buildJql(search, selections)
  // true when the JQL was written by hand and Basic cant show it
  const isCustomJql = applied !== basicJql
  const activeCount = isCustomJql ? 1 : countSelections(selections) + (search.trim() ? 1 : 0)

  const apply = (jql: string) => {
    setApplied(jql)
    onChange?.(jql)
  }

  const changeBasic = (nextSearch: string, nextSelections: Selections) => {
    setSearch(nextSearch)
    setSelections(nextSelections)
    apply(buildJql(nextSearch, nextSelections))
  }

  const toggleOption = (fieldKey: string, value: string) => {
    const current = selections[fieldKey] ?? []
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value]
    changeBasic(search, { ...selections, [fieldKey]: next })
  }

  const switchMode = (next: Mode) => {
    if (next === 'jql') {
      setDraft(applied)
      setError(null)
    }
    setMode(next)
  }

  const runJql = () => {
    const jql = draft.trim()
    const problem = checkJql(jql)
    setError(problem)
    if (!problem) apply(jql)
  }

  const clearAll = () => {
    setDraft('')
    setError(null)
    changeBasic('', {})
  }

  const openHelp = () => {
    // @forge/bridge throws as soon as its imported outside Jira, so only load
    // it here and fall back to a normal new tab for local dev
    import('@forge/bridge')
      .then(({ router }) => router.open(JQL_HELP_URL))
      .catch(() => window.open(JQL_HELP_URL, '_blank', 'noopener'))
  }

  const field = FILTER_FIELDS.find((f) => f.key === activeField) ?? FILTER_FIELDS[0]

  const content = () => (
    <div className='filterPanel'>
      <div className='filterHeader'>
        <div className='filterModes' role='radiogroup' aria-label='Filter mode'>
          {(['basic', 'jql'] as const).map((option) => (
            <button
              key={option}
              type='button'
              role='radio'
              aria-checked={mode === option}
              className='filterMode'
              onClick={() => switchMode(option)}
            >
              {option === 'basic' ? 'Basic' : 'JQL'}
            </button>
          ))}
        </div>

        <Button appearance='subtle' spacing='compact' isDisabled={activeCount === 0} onClick={clearAll}>
          Clear filters
        </Button>
      </div>

      {mode === 'basic' ? (
        <>
          <div className='filterInput'>
            <SearchIcon label='' size='small' />
            <input
              type='text'
              value={search}
              placeholder='Search work'
              aria-label='Search work'
              onChange={(e) => changeBasic(e.target.value, selections)}
            />
          </div>

          {isCustomJql && (
            <p className='filterNote'>
              Your JQL query can't be shown in Basic. Changing a filter here replaces it.
            </p>
          )}

          <div className='filterBasic'>
            <div className='filterFields' role='tablist' aria-orientation='vertical'>
              {FILTER_FIELDS.map((f) => {
                const count = selections[f.key]?.length ?? 0
                return (
                  <button
                    key={f.key}
                    type='button'
                    role='tab'
                    aria-selected={f.key === field.key}
                    className='filterField'
                    onClick={() => setActiveField(f.key)}
                  >
                    <span>{f.label}</span>
                    {count > 0 && <span className='filterBadge'>{count}</span>}
                    <ChevronRightIcon label='' size='small' />
                  </button>
                )
              })}
            </div>

            <FieldOptions
              // remount so each field starts with an empty search box
              key={field.key}
              field={field}
              selected={selections[field.key] ?? []}
              onToggle={(value) => toggleOption(field.key, value)}
            />
          </div>
        </>
      ) : (
        <>
          <div className={error ? 'filterJql filterJqlInvalid' : 'filterJql'}>
            <div className='filterJqlGutter' aria-hidden='true'>
              {draft.split('\n').map((_, line) => (
                <div key={line}>{line + 1}</div>
              ))}
            </div>
            <textarea
              value={draft}
              rows={Math.max(3, draft.split('\n').length)}
              spellCheck={false}
              autoFocus
              placeholder='e.g. status = "In Progress" AND assignee = currentUser()'
              aria-label='JQL query'
              aria-invalid={error !== null}
              onChange={(e) => {
                setDraft(e.target.value)
                setError(null)
              }}
              onKeyDown={(e) => {
                // enter searches, shift+enter adds a line, same as Jira
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  runJql()
                }
              }}
            />
            <Button appearance='primary' spacing='compact' aria-label='Search' onClick={runJql}>
              <SearchIcon label='' size='small' />
            </Button>
          </div>

          <div className='filterJqlFooter'>
            {error ? (
              <span className='filterJqlStatus filterJqlError' role='alert'>
                <StatusErrorIcon label='' size='small' />
                {error}
              </span>
            ) : draft.trim() === applied && applied !== '' ? (
              <span className='filterJqlStatus'>
                <CheckMarkIcon label='' size='small' />
                Query applied
              </span>
            ) : (
              <span className='filterJqlStatus'>Press Enter to search</span>
            )}

            <button type='button' className='filterLink' onClick={openHelp}>
              Syntax help
              <LinkExternalIcon label='' size='small' />
            </button>
          </div>
        </>
      )}
    </div>
  )

  return (
    // not @atlaskit/popup: under StrictMode in dev it opens without its content
    <div className='filter' ref={rootRef}>
      <Button
        appearance='subtle'
        isSelected={isOpen || activeCount > 0}
        iconBefore={() => <FilterIcon label='' />}
        aria-expanded={isOpen}
        aria-haspopup='dialog'
        onClick={() => setIsOpen(!isOpen)}
      >
        Filter
        {activeCount > 0 && <span className='filterBadge'>{activeCount}</span>}
      </Button>

      {isOpen && (
        <div className='filterPopup' role='dialog' aria-label='Filter'>
          {content()}
        </div>
      )}
    </div>
  )
}

export default Filter
