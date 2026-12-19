import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import {
  nodeResponse,
  rawBookmarkCategory,
  rawKItems,
  rawLastKItem,
  rawPerson,
  rawVisitor,
} from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'

// jsdom has no layout: the tests say where things are on screen, as the page is scrolled so.
// The menu covers nothing there (what keeps to its top keeps to 0).
const scrolledTo = (top: number | ((el: Element) => number)) => {
  const at = typeof top === 'number' ? () => top : top
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element
  ) {
    const y = at(this)
    return { top: y, bottom: y } as DOMRect
  })
  act(() => {
    window.dispatchEvent(new Event('scroll'))
  })
}

const originalScrollTo = window.scrollTo

beforeEach(() => {
  setStoredConfig({ 'global.stickyHeaders': true, 'k.autoLoadOnScroll': false })
  window.scrollTo = jest.fn()
  scrolledTo(200)
})

afterEach(() => {
  jest.restoreAllMocks()
  window.scrollTo = originalScrollTo
})

const bar = (name: string) => screen.queryByRole('region', { name })
const sections = (name: string) =>
  Array.from(bar(name)!.querySelectorAll('.sticky-bar-section')).map((b) => b.textContent)

describe('the header of a home module', () => {
  const header = () =>
    screen.getByText('most.populated.nodes').closest('.module-header') as HTMLElement

  beforeEach(() => {
    mockBackend({ people: [rawPerson({ id: '402', name: 'Busy' })] })
  })

  it('is kept on top while the module scrolls under the menu, and taken back up from there', async () => {
    renderApp('/home')
    await screen.findByText('Busy')
    expect(header()).toHaveClass('sticky')
    expect(header()).not.toHaveClass('pinned')

    scrolledTo(-100)
    await waitFor(() => expect(header()).toHaveClass('pinned'))
    await userEvent.click(screen.getByText('most.populated.nodes'))
    // Back to where the module starts: not to the module's page
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: -100, behavior: 'smooth' })
    expect(window.location.hash).toBe('#/home')
  })

  it("opens the module's page where it is", async () => {
    renderApp('/home')
    await screen.findByText('Busy')
    await userEvent.click(screen.getByText('most.populated.nodes'))
    await waitFor(() => expect(window.location.hash).toBe('#/module/mpn'))
    expect(window.scrollTo).not.toHaveBeenCalledWith(expect.objectContaining({ top: 200 }))
  })

  it('is kept on top on the module\u2019s own page too', async () => {
    renderApp('/module/mpn')
    await screen.findByText('Busy')
    scrolledTo(-100)
    await waitFor(() => expect(header()).toHaveClass('pinned'))
  })

  it('stays where it is when the option is off', async () => {
    setStoredConfig({ 'global.stickyHeaders': false })
    renderApp('/home')
    await screen.findByText('Busy')
    scrolledTo(-100)
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(header()).not.toHaveClass('sticky')
    expect(header()).not.toHaveClass('pinned')
  })
})

describe('the sticky bar of the bookmarks', () => {
  const child = (id: string, name: string) => ({
    id,
    name,
    unread: 0,
    hasDescendants: false,
    lastVisit: '2026-03-05 10:00:00',
  })

  beforeEach(() => {
    mockBackend({
      bookmarks: [
        rawBookmarkCategory({ id: '300', name: 'Music', children: [child('501', 'Jazz 2024')] }),
        rawBookmarkCategory({ id: '301', name: 'Code', children: [child('503', 'React hooks')] }),
      ],
    })
  })

  it('names the category the reader is in, and takes them to its start or to the top', async () => {
    renderApp('/bookmarks')
    await screen.findByText('React hooks')
    expect(bar('Bookmarks')).toBeNull()

    // Music has gone under the menu, Code is still below
    const code = screen.getByText('Code').closest('.book-cat')
    scrolledTo((el) => (el === code || code?.contains(el) ? 300 : -100))
    await waitFor(() => expect(bar('Bookmarks')).not.toBeNull())
    await waitFor(() => expect(sections('Bookmarks')).toEqual(['bookmarks', 'Music']))

    await userEvent.click(within(bar('Bookmarks')!).getByRole('button', { name: 'Music' }))
    expect(window.scrollTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ behavior: 'smooth' })
    )
    await userEvent.click(within(bar('Bookmarks')!).getByRole('button', { name: 'bookmarks' }))
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' })
  })
})

describe('the sticky bar of K', () => {
  it('says which K, and takes the reader to the top', async () => {
    mockBackend({ k: rawKItems(6), lastK: [rawLastKItem({ node_name: 'daily pick' })] })
    renderApp('/k')
    await screen.findAllByText(/./, { selector: '.comment-title' })
    scrolledTo(-100)
    await waitFor(() => expect(bar('K')).not.toBeNull())
    expect(sections('K')).toEqual(['K'])

    await userEvent.click(screen.getByRole('button', { name: '1D' }))
    await screen.findByText('daily pick')
    expect(sections('K')).toEqual(['K', '1D'])
    await userEvent.click(within(bar('K')!).getByRole('button', { name: '1D' }))
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' })
  })
})

describe('the sticky bar of a page about a node', () => {
  const node = { '500': nodeResponse({ node_id: '500', node_name: 'Some forum' }) }

  it.each([
    [
      'stats',
      '/stats/500',
      { visitors: { '500': [rawVisitor({ userId: '2001', login: 'bob' })] } },
    ],
    ['K', '/k/500', {}],
  ])('names the node on its %s', async (_, route, data) => {
    mockBackend({ nodes: node, ...data })
    renderApp(route)
    await screen.findByRole('heading', { name: 'Some forum' })
    expect(bar('Node')).toBeNull()
    scrolledTo(-100)
    await waitFor(() => expect(bar('Node')).not.toBeNull())
    await userEvent.click(within(bar('Node')!).getByRole('button', { name: 'Some forum' }))
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' })
  })
})

describe('the sticky bar of the search', () => {
  it('names what is searched for', async () => {
    mockBackend({ searchable: [] })
    renderApp('/search')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search for' }), 'linux{Enter}')
    await waitFor(() => expect(document.querySelector('.search-term')).not.toBeNull())
    scrolledTo(-100)
    await waitFor(() => expect(bar('Search')).not.toBeNull())
    expect(sections('Search')).toEqual(['search', '“linux” views'])
  })
})
