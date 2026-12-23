import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deferred, mockBackend } from '@/test/mockBackend'
import type { BackendData } from '@/test/mockBackend'
import { config } from '@/config'
import { nodeResponse, rawSearchResult } from '@/test/fixtures'
import { navigateTo, renderApp } from '@/test/render'
import { writeHistoryState } from '@/utils/historyStateStore'
import * as searchTerms from '@/utils/searchTerms'

const searchPath = `/id/${config.searchNodeId}/${config.templates.search}`

const searchable = [
  rawSearchResult({
    node_id: '801',
    node_name: 'Linux na starom notebooku',
    node_content: 'Mam stary ThinkPad a hladam distribuciu. Debian je svizny.',
    node_creator_name: 'alice',
    node_created: '2026-11-28 21:14:00',
    k: '5',
    node_children_count: '23',
  }),
  rawSearchResult({
    node_id: '802',
    node_name: 'Kava, ktora chuti ako Linux',
    node_content: 'Horka a zadarmo.',
    node_creator_name: 'bob',
    node_created: '2024-02-11 09:12:00',
    k: '1',
  }),
  rawSearchResult({
    node_id: '803',
    node_name: 'Ranna kava',
    node_content: 'Kde je dobra filtrovana kava pred osmou?',
    node_creator_name: 'carol',
    node_created: '2026-12-09 07:05:00',
  }),
  rawSearchResult({
    node_id: '804',
    node_name: 'Moj prvy kernel panic',
    node_content: 'Linux 6.15, vlastny build.',
    node_creator_name: 'bob',
    node_created: '2026-09-12 03:33:00',
    k: '8',
  }),
]

const field = () => screen.getByRole('searchbox', { name: 'Search for' })
const submitButton = () => screen.getByRole('button', { name: /^(search|add)$/ })
const titles = () =>
  Array.from(document.querySelectorAll('.search-result-title')).map((a) => a.textContent)
const terms = () =>
  Array.from(document.querySelectorAll('.search-term')).map(
    (li) =>
      (li.querySelector('.search-term-query')!.textContent ?? '') +
      (li.querySelector('.search-term-order')?.textContent ?? '') +
      ' ' +
      li.querySelector('.search-term-count')!.textContent
  )
const orderTab = (name: string) =>
  within(screen.getByRole('group', { name: 'Order' })).getByRole('button', { name })
const sortTab = (name: string) =>
  within(screen.getByRole('group', { name: 'Sort' })).getByRole('button', { name })

function openSearch(data: Partial<BackendData> = {}) {
  const backend = mockBackend({ searchable, ...data })
  renderApp('/search')
  return backend
}

async function search(text: string) {
  await userEvent.type(field(), `${text}{Enter}`)
  await waitFor(() => expect(document.querySelector('.search-term.loading')).toBeNull())
}

describe('search page', () => {
  it('asks for a search by views first, as the site does, and needs 2 characters', async () => {
    openSearch()

    expect(field()).toHaveFocus()
    expect(orderTab('views')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.type(field(), 'l')
    expect(submitButton()).toBeDisabled()
    // Nothing is said about it: the button is off
    expect(screen.queryByText(/2 characters/)).not.toBeInTheDocument()
    await userEvent.type(field(), 'i')
    expect(submitButton()).toBeEnabled()
  })

  it("searches on the site's search node and lists what it found", async () => {
    const backend = openSearch()

    await search('linux')

    expect(titles()).toEqual([
      'Linux na starom notebooku',
      'Kava, ktora chuti ako Linux',
      'Moj prvy kernel panic',
    ])
    expect(backend.posts(searchPath).map((r) => r.form)).toEqual([
      { search: 'linux', order_by: 'node_views', template_event: 'search' },
    ])
    expect(terms()).toEqual(['linuxviews 3'])
    expect(screen.getByText('3 found')).toBeInTheDocument()
    expect(document.title).toContain('Search: linux')

    const first = document.querySelector('.search-result')!
    expect(
      within(first as HTMLElement).getByRole('link', { name: 'Linux na starom notebooku' })
    ).toHaveAttribute('href', '#/id/801')
    expect(within(first as HTMLElement).getByRole('link', { name: 'alice' })).toHaveAttribute(
      'href',
      '#/id/2000'
    )
    expect(first).toHaveTextContent('5K')
    expect(first).toHaveTextContent('23 children')
    // The searched word is pointed out, and one search has no ticks
    expect(first.querySelector('.search-hit')).toHaveTextContent('Linux')
    expect(first.querySelector('.search-ticks')).toBeNull()

    // With results, the field adds another search
    expect(field()).toHaveAttribute('placeholder', 'Add another search')
    expect(submitButton()).toHaveTextContent('add')
  })

  it('mixes another search into the results, each once, those both found first, with ticks', async () => {
    const backend = openSearch()
    await search('linux')
    await userEvent.click(orderTab('K'))
    await search('kava')

    expect(terms()).toEqual(['linuxviews 3', 'kavaK 2'])
    expect(titles()[0]).toBe('Kava, ktora chuti ako Linux')
    expect(titles()).toHaveLength(4)
    expect(document.querySelector('.search-count-text')).toHaveTextContent('4 found · 1 shared')

    const ticks = screen.getByRole('img', { name: 'found by 2 of 2: linux, kava' })
    expect(ticks.querySelectorAll('.search-tick.on')).toHaveLength(2)
    expect(
      screen.getByRole('img', { name: 'found by 1 of 2: kava' }).querySelectorAll('.search-tick.on')
    ).toHaveLength(1)

    expect(backend.posts(searchPath).map((r) => [r.form.search, r.form.order_by])).toEqual([
      ['linux', 'node_views'],
      ['kava', 'k'],
    ])
  })

  it('narrows to what every search found, by its count, and back', async () => {
    openSearch()
    await search('linux')
    expect(screen.queryByRole('button', { name: /shared/ })).not.toBeInTheDocument()
    await search('kava')

    const found = screen.getByRole('button', { name: '4 found' })
    const shared = screen.getByRole('button', { name: '1 shared' })
    expect(found).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(shared)
    expect(titles()).toEqual(['Kava, ktora chuti ako Linux'])
    expect(shared).toHaveAttribute('aria-pressed', 'true')
    // The counts stay what they are
    expect(document.querySelector('.search-count-text')).toHaveTextContent(/^4 found · 1 shared$/)

    await userEvent.click(found)
    expect(titles()).toHaveLength(4)

    // Nothing found by both: nothing to narrow to
    await userEvent.click(screen.getByRole('button', { name: 'Remove “kava” views' }))
    await search('ranna')
    expect(screen.getByRole('button', { name: '0 shared' })).toBeDisabled()
  })

  it('takes the same words again in another order, but not in the same one', async () => {
    const backend = openSearch()
    await search('linux')
    await search('Linux')
    expect(terms()).toEqual(['linuxviews 3'])
    expect(backend.posts(searchPath)).toHaveLength(1)
    expect(field()).toHaveValue('')

    await userEvent.click(orderTab('created'))
    await search('linux')
    // Created reads "new"
    expect(terms()).toEqual(['linuxviews 3', 'linuxnew 3'])
    expect(backend.posts(searchPath)).toHaveLength(2)
  })

  it('takes a term away with its results, without asking again; the last one ends the search', async () => {
    const backend = openSearch()
    await search('linux')
    await search('ranna')
    expect(titles()).toContain('Ranna kava')

    await userEvent.click(screen.getByRole('button', { name: 'Remove “ranna” views' }))
    expect(titles()).not.toContain('Ranna kava')
    expect(backend.posts(searchPath)).toHaveLength(2)

    await userEvent.click(screen.getByRole('button', { name: 'Remove “linux” views' }))
    expect(titles()).toEqual([])
    expect(field()).toHaveAttribute('placeholder', 'Search kyberia')
    // The search is among the recent ones, as it was before the last term went
    expect(screen.getByRole('region', { name: 'Recent searches' })).toHaveTextContent('linux views')
  })

  it('filters the results behind a button, by words or by a user, with the sort always there', async () => {
    openSearch()
    await search('linux')

    expect(screen.queryByRole('searchbox', { name: 'Filter results' })).not.toBeInTheDocument()
    expect(sortTab('as found')).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'filter results' }))
    const filter = screen.getByRole('searchbox', { name: 'Filter results' })
    expect(filter).toHaveAttribute('placeholder', 'Filter these results')

    await userEvent.type(filter, 'debian')
    expect(titles()).toEqual(['Linux na starom notebooku'])
    expect(document.querySelector('.search-count-text')).toHaveTextContent('1 shown · 3 found')
    // The content shown has the filtered word, marked
    expect(document.querySelector('.search-result-snippet mark')).toHaveTextContent('Debian')
    expect(screen.getByRole('button', { name: 'filter results 1' })).toBeInTheDocument()

    await userEvent.clear(filter)
    await userEvent.type(filter, '@@bob@@')
    expect(titles()).toEqual(['Kava, ktora chuti ako Linux', 'Moj prvy kernel panic'])

    await userEvent.click(sortTab('newest'))
    expect(titles()).toEqual(['Moj prvy kernel panic', 'Kava, ktora chuti ako Linux'])

    await userEvent.clear(filter)
    await userEvent.click(sortTab('K'))
    expect(titles()).toEqual([
      'Moj prvy kernel panic',
      'Linux na starom notebooku',
      'Kava, ktora chuti ako Linux',
    ])
  })

  const loadMore = () => screen.getByRole('button', { name: /load more/ })

  it('says when a search found more, and loads it on a tap of its term', async () => {
    const backend = openSearch({ listingAmount: 2 })
    await search('linux')

    expect(terms()).toEqual(['linuxviews 2+'])
    expect(titles()).toHaveLength(2)
    expect(screen.getByText('+ found more: tap the search above to load it.')).toBeInTheDocument()

    await userEvent.click(loadMore())
    await waitFor(() => expect(terms()).toEqual(['linuxviews 3']))
    expect(titles()).toEqual([
      'Linux na starom notebooku',
      'Kava, ktora chuti ako Linux',
      'Moj prvy kernel panic',
    ])
    // The page was short: there is nothing more, and nothing to tap
    expect(screen.queryByText(/found more/)).not.toBeInTheDocument()
    expect(document.querySelector('.search-term-main')).toBeDisabled()
    expect(backend.posts(searchPath).map((r) => r.form.get_children_offset)).toEqual([
      undefined,
      '2',
    ])
  })

  it('loads more of one term alone', async () => {
    const backend = openSearch({ listingAmount: 1 })
    await search('linux')
    await search('kava')
    expect(terms()).toEqual(['linuxviews 1+', 'kavaviews 1+'])

    await userEvent.click(screen.getByRole('button', { name: /“kava” views.*load more/ }))
    await waitFor(() => expect(terms()).toEqual(['linuxviews 1+', 'kavaviews 2+']))
    expect(backend.posts(searchPath).at(-1)?.form).toMatchObject({
      search: 'kava',
      get_children_offset: '1',
    })
  })

  it('keeps what it found when more cannot be loaded, and tries again on a tap', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const backend = openSearch({ listingAmount: 2 })
    await search('linux')
    let fail = true
    backend.on(searchPath, () => (fail ? { status: 500 } : undefined))

    await userEvent.click(loadMore())
    expect(await screen.findByText(/could not load more/)).toBeInTheDocument()
    expect(titles()).toHaveLength(2)

    fail = false
    await userEvent.click(loadMore())
    await waitFor(() => expect(terms()).toEqual(['linuxviews 3']))
    expect(screen.queryByText(/could not load more/)).not.toBeInTheDocument()
    error.mockRestore()
  })

  it('stops when a page brings nothing new', async () => {
    const backend = openSearch({ listingAmount: 2 })
    await search('linux')
    // A server that does not page: every page is the first one
    backend.on(searchPath, (req) => {
      delete req.form.get_children_offset
      return undefined
    })

    await userEvent.click(loadMore())
    await waitFor(() => expect(terms()).toEqual(['linuxviews 2']))
  })

  it('offers the recent searches when nothing is found, and before searching', async () => {
    openSearch()
    await search('kava')
    await userEvent.click(screen.getByRole('button', { name: 'clear' }))

    const recent = screen.getByRole('region', { name: 'Recent searches' })
    expect(recent).toHaveTextContent('kava views')

    await search('zzzz')
    expect(screen.getByText('Nothing found')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Recent searches' })).toHaveTextContent('zzzz views')
  })

  it('searches a recent search again, all its terms, and forgets one', async () => {
    const backend = openSearch()
    await userEvent.click(orderTab('K'))
    await search('linux')
    await search('kava')
    await userEvent.click(screen.getByRole('button', { name: 'clear' }))

    const recent = screen.getByRole('region', { name: 'Recent searches' })
    await userEvent.click(within(recent).getByRole('button', { name: /linux K \+ kava K/ }))
    await waitFor(() => expect(terms()).toEqual(['linuxK 3', 'kavaK 2']))
    expect(backend.posts(searchPath)).toHaveLength(4)

    await userEvent.click(screen.getByRole('button', { name: 'clear' }))
    await userEvent.click(screen.getByRole('button', { name: 'Forget “linux” K + “kava” K' }))
    expect(screen.queryByRole('region', { name: 'Recent searches' })).not.toBeInTheDocument()
  })

  it('shows a search that failed, and tries it again on a tap', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const backend = openSearch()
    let fail = true
    backend.on(searchPath, () => (fail ? { status: 500 } : undefined))

    await search('linux')
    expect(screen.getByText('“linux” views: Failed to fetch: 500')).toBeInTheDocument()
    expect(terms()).toEqual(['linuxviews !'])

    fail = false
    await userEvent.click(screen.getByRole('button', { name: '“linux” views failed: try again' }))
    await waitFor(() => expect(titles()).toHaveLength(3))
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument()
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('keeps the results shown while more are loaded, and asks once', async () => {
    const backend = openSearch({ listingAmount: 2 })
    await search('linux')
    const answer = deferred<undefined>()
    backend.on(searchPath, () => answer.promise)

    await userEvent.click(loadMore())
    expect(titles()).toHaveLength(2)
    expect(screen.getByText(/searching…/)).toBeInTheDocument()
    expect(document.querySelector('.search-term.loading')).not.toBeNull()
    await userEvent.click(loadMore())
    expect(backend.posts(searchPath)).toHaveLength(2)

    await act(async () => answer.resolve(undefined))
    await waitFor(() => expect(document.querySelector('.search-term.loading')).toBeNull())
    expect(terms()).toEqual(['linuxviews 3'])
  })

  it('finds the results as they were, back from one of them, without searching again', async () => {
    const backend = openSearch({
      nodes: { '801': nodeResponse({ node_id: '801', node_name: 'Linux na starom notebooku' }) },
    })
    await search('linux')
    await userEvent.click(screen.getByRole('link', { name: 'Linux na starom notebooku' }))
    await screen.findByRole('heading', { name: 'Linux na starom notebooku' })

    await act(async () => {
      window.history.back()
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    await waitFor(() => expect(titles()).toHaveLength(3))
    expect(terms()).toEqual(['linuxviews 3'])
    expect(backend.posts(searchPath)).toHaveLength(1)
  })

  it('keeps the terms but not the results once many other lists were used, and asks again', async () => {
    const backend = openSearch({
      listingAmount: 2,
      nodes: { '801': nodeResponse({ node_id: '801', node_name: 'Linux na starom notebooku' }) },
    })
    await search('linux')
    await userEvent.click(loadMore())
    await waitFor(() => expect(titles()).toHaveLength(3))
    await userEvent.click(screen.getByRole('link', { name: 'Linux na starom notebooku' }))
    await screen.findByRole('heading', { name: 'Linux na starom notebooku' })
    for (let i = 0; i < 10; i++) writeHistoryState(`other ${i}`, 'list', ['big'], () => [])

    act(() => window.history.back())
    await waitFor(() => expect(terms()).toEqual(['linuxviews 2+']))
    expect(titles()).toHaveLength(2)
    expect(backend.posts(searchPath)).toHaveLength(3)
  })

  it('does not read the results again while another search is typed', async () => {
    openSearch()
    await search('linux')
    const snippet = jest.spyOn(searchTerms, 'snippet')

    await userEvent.type(field(), 'kava')
    expect(snippet).not.toHaveBeenCalled()

    // What the rows show did change: each is read once more
    await userEvent.click(screen.getByRole('button', { name: 'filter results' }))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter results' }), 'k')
    expect(titles()).toHaveLength(3)
    expect(snippet).toHaveBeenCalledTimes(3)
    snippet.mockRestore()
  })
})

describe('leaving the search', () => {
  beforeEach(() => mockBackend())

  const close = () => screen.getByRole('button', { name: 'Close the search' })

  it('steps back to the page it was opened from', async () => {
    renderApp('/home')
    await screen.findByTitle('Home')
    navigateTo('/bookmarks')
    await userEvent.click(screen.getByLabelText('Toggle side panel'))
    await userEvent.click(screen.getByRole('link', { name: 'Search' }))
    await waitFor(() => expect(window.location.hash).toBe('#/search'))

    const entries = window.history.length
    await userEvent.click(close())
    await waitFor(() => expect(window.location.hash).toBe('#/bookmarks'))
    expect(window.history.length).toBe(entries)
  })

  it('opened by its address, goes to the first screen in its place', async () => {
    renderApp('/search')

    const entries = window.history.length
    await userEvent.click(close())
    await waitFor(() => expect(window.location.hash).toBe('#/home'))
    expect(window.history.length).toBe(entries)
  })

  it('opened again while open, keeps the way out it had', async () => {
    // The entry before it is not a page the search was opened from
    window.location.hash = '#/bookmarks'
    renderApp('/search')
    await userEvent.click(screen.getByLabelText('Toggle side panel'))
    await userEvent.click(screen.getByRole('link', { name: 'Search' }))

    const entries = window.history.length
    await userEvent.click(close())
    await waitFor(() => expect(window.location.hash).toBe('#/home'))
    expect(window.history.length).toBe(entries)
  })
})
