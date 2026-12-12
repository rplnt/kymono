import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { jsonScript, mockBackend } from '@/test/mockBackend'
import type { BackendData } from '@/test/mockBackend'
import { config } from '@/config'
import { nodeResponse, rawKItem, rawKItems } from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'

const kPath = `/id/500/${config.templates.k}`

const titles = () =>
  Array.from(document.querySelectorAll('.k-view .comment-title')).map((a) => a.textContent)

const tab = (name: string) => screen.getByRole('button', { name })

function backendWith(data: Partial<BackendData> = {}) {
  return mockBackend({
    nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum' }) },
    ...data,
  })
}

async function openK(data: Partial<BackendData> = {}) {
  const backend = backendWith(data)
  renderApp('/k/500')
  await screen.findByRole('heading', { name: 'Some forum' })
  return backend
}

describe('K of a node', () => {
  // jsdom has no layout, so loading on scroll would load every page at once
  beforeEach(() => setStoredConfig({ 'k.autoLoadOnScroll': false }))

  it('lists the K of the node in the order the server gives it, under the node', async () => {
    const backend = await openK({ nodeK: { '500': { k: rawKItems(3) } } })

    expect(titles()).toEqual(['k item 1', 'k item 2', 'k item 3'])
    expect(screen.getByRole('link', { name: 'Some forum' })).toHaveAttribute('href', '#/id/500')
    expect(tab('K')).toHaveAttribute('aria-pressed', 'true')
    // The first page of K asks for nothing in particular
    expect(backend.posts(kPath)).toHaveLength(1)
    expect(backend.posts(kPath)[0].form).toEqual({})
    expect(document.title).toContain('K: Some forum')
  })

  it('asks for my_K and given_K by their tabs', async () => {
    const backend = await openK({
      nodeK: {
        '500': {
          k: [rawKItem({ node_id: '601', node_name: 'everyone' })],
          my_k: [rawKItem({ node_id: '602', node_name: 'mine' })],
          given_k: [rawKItem({ node_id: '603', node_name: 'given' })],
        },
      },
    })

    await userEvent.click(tab('my K'))
    expect(await screen.findByText('mine')).toBeInTheDocument()
    expect(titles()).toEqual(['mine'])
    expect(tab('my K')).toHaveAttribute('aria-pressed', 'true')
    expect(tab('K')).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(tab('given K'))
    expect(await screen.findByText('given')).toBeInTheDocument()
    expect(titles()).toEqual(['given'])

    expect(backend.posts(kPath).map((r) => r.form.k_type)).toEqual([undefined, 'my_k', 'given_k'])
  })

  it("pages by the reader's listing amount, from where the last page ended", async () => {
    const backend = await openK({ nodeK: { '500': { k: rawKItems(5) } }, listingAmount: 2 })

    expect(titles()).toEqual(['k item 1', 'k item 2'])

    await userEvent.click(screen.getByRole('button', { name: 'load next page' }))
    await screen.findByText('k item 4')
    expect(titles()).toEqual(['k item 1', 'k item 2', 'k item 3', 'k item 4'])

    await userEvent.click(screen.getByRole('button', { name: 'load next page' }))
    await screen.findByText('k item 5')
    // A short page is the last one
    expect(screen.queryByRole('button', { name: 'load next page' })).not.toBeInTheDocument()

    expect(backend.posts(kPath).map((r) => r.form.get_children_offset)).toEqual([
      undefined,
      '2',
      '4',
    ])
  })

  it('keeps the tab while paging', async () => {
    const backend = await openK({ nodeK: { '500': { my_k: rawKItems(3) } }, listingAmount: 2 })

    await userEvent.click(tab('my K'))
    await screen.findByText('k item 2')
    await userEvent.click(screen.getByRole('button', { name: 'load next page' }))
    await screen.findByText('k item 3')

    expect(backend.posts(kPath).at(-1)?.form).toEqual({ k_type: 'my_k', get_children_offset: '2' })
  })

  it('stops paging when a page brings nothing new', async () => {
    const backend = await openK({ nodeK: { '500': { k: rawKItems(4) } }, listingAmount: 2 })
    // A server that does not page: every page is the first one
    backend.on(kPath, () => ({
      body:
        jsonScript('kymono.k', rawKItems(2)) +
        jsonScript('kymono.kNode', {
          node: nodeResponse({ node_id: '500', node_name: 'Some forum' }).node,
          kType: '',
          listing_amount: 2,
          offset: 0,
        }),
    }))

    await userEvent.click(screen.getByRole('button', { name: 'load next page' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'load next page' })).not.toBeInTheDocument()
    )
    expect(backend.posts(kPath)).toHaveLength(2)
    expect(titles()).toEqual(['k item 1', 'k item 2'])
  })

  it('loads the next pages as the reader reaches the end, when that is on', async () => {
    setStoredConfig({ 'k.autoLoadOnScroll': true })
    const backend = backendWith({ nodeK: { '500': { k: rawKItems(5) } }, listingAmount: 2 })
    renderApp('/k/500')

    // jsdom is always at the end of the page
    expect(await screen.findByText('k item 5')).toBeInTheDocument()
    expect(backend.posts(kPath)).toHaveLength(3)
  })

  it('says so when there is no K', async () => {
    await openK()

    expect(screen.getByText('No karma items')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'load next page' })).not.toBeInTheDocument()
  })

  it('says so when the node cannot be read', async () => {
    mockBackend()
    renderApp('/k/500')

    expect(
      await screen.findByText("you don't have permissions for viewing this data node")
    ).toBeInTheDocument()
  })

  it('gives K from the list', async () => {
    const backend = await openK({ nodeK: { '500': { k: rawKItems(1) } } })

    await userEvent.click(screen.getByText('give k'))

    expect(await screen.findByText('k given')).toBeInTheDocument()
    expect(backend.posts('/id/601/')[0].form).toEqual({ event: 'K', anticsrf: 'test-anticsrf' })
  })
})
