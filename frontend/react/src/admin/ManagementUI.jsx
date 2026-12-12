import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'

export function ListFilters({ list, filters = [], searchLabel = 'Search' }) {
  const { search, setSearch } = list
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = new URLSearchParams()
    for (const [name, value] of form) {
      if (String(value).trim()) next.set(name, value)
    }
    if (search.has('customer_id')) next.set('customer_id', search.get('customer_id'))
    setSearch(next)
  }

  return <form className="card admin-dashboard-panel management-filters" onSubmit={submit} key={search.toString()}>
    <label>{searchLabel}<input name="q" type="search" maxLength={100} defaultValue={search.get('q') ?? ''} /></label>
    {filters.map(({ name, label, options }) => <label key={name}>{label}<select name={name} defaultValue={search.get(name) ?? ''}>
      <option value="">All</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select></label>)}
    <Button type="submit">Apply filters</Button>
  </form>
}

export function ManagementState({ resource, label }) {
  if (resource.loading || resource.error?.status === 401) return <Loading label={label} />
  if (!resource.error) return null
  return <section className="card admin-dashboard-panel">
    <p role="alert">{resource.error.message}</p><Button variant="outline" onClick={resource.reload}>Try again</Button>
  </section>
}

export function ManagementTable({ list, columns, children, label, empty }) {
  if (list.loading || list.error) return <ManagementState resource={list} label={'Loading ' + label.toLowerCase()} />
  const { items, page, pages, total } = list.data
  function toPage(value) {
    const query = new URLSearchParams(list.search)
    query.set('page', value)
    list.setSearch(query)
  }

  return <section className="card admin-dashboard-panel">
    {items.length ? (
      <div className="admin-table-scroll" role="region" aria-label={label} tabIndex={0}>
        <table>
          <thead><tr>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
          <tbody>{items.map(children)}</tbody>
        </table>
      </div>
    ) : <p>{empty}</p>}
    {pages > 1 && <nav className="management-pagination" aria-label={label + ' pages'}>
      <Button size="sm" variant="outline" disabled={page === 1} onClick={() => toPage(page - 1)}>Previous</Button>
      <span>Page {page} of {pages} · {total} results</span>
      <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => toPage(page + 1)}>Next</Button>
    </nav>}
  </section>
}
