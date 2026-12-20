import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { config } from '@/config'
import { mockBackend } from '@/test/mockBackend'
import { rawBookmarkCategory, rawLastKItem, rawPerson, rawSubmission } from '@/test/fixtures'
import { renderApp, setHostPage, setStoredConfig } from '@/test/render'

const many = <T,>(length: number, make: (i: number) => T) =>
  Array.from({ length }, (_, i) => make(i))
const count = (selector: string) => document.querySelectorAll(`.home-module ${selector}`).length

describe('Module page', () => {
  it('shows a module that is off on Home', async () => {
    setStoredConfig({ 'home.mpnEnabled': false })
    mockBackend({ people: [rawPerson({ id: '402', name: 'Busy' })] })
    renderApp('/module/mpn')

    expect(await screen.findByText('Busy')).toBeInTheDocument()
  })

  it('shows all submissions, whatever is set for Home', async () => {
    setStoredConfig({ 'home.latestSubmissionsCount': 3, 'home.latestSubmissionsMax': 5 })
    mockBackend({
      submissions: many(40, (i) =>
        rawSubmission({ node_id: `${900 + i}`, node_name: `post ${i}` })
      ),
    })
    renderApp('/module/latest-submissions')
    await screen.findByText('post 0')

    expect(count('.submission-card')).toBe(40)
    expect(screen.queryByText(/^show \d+ more$/)).not.toBeInTheDocument()
  })

  it("shows all friends' submissions, and only theirs", async () => {
    setHostPage({ friends: ['2001'] })
    mockBackend({
      submissions: many(40, (i) =>
        rawSubmission({
          node_id: `${900 + i}`,
          node_name: `post ${i}`,
          node_creator: i % 2 ? '2002' : '2001',
        })
      ),
    })
    renderApp('/module/friends-submissions')
    await screen.findByText('post 0')

    expect(count('.submission-card')).toBe(20)
  })

  it('leaves space for the time between submissions, on both submission pages', async () => {
    const submissions = [
      rawSubmission({ node_id: '900', node_name: 'post 0', node_created: '2026-03-07 14:00:00' }),
      rawSubmission({ node_id: '901', node_name: 'post 1', node_created: '2026-03-07 13:45:00' }),
      rawSubmission({ node_id: '902', node_name: 'post 2', node_created: '2026-03-07 12:15:00' }),
    ]
    const gaps = () =>
      [...document.querySelectorAll<HTMLElement>('.submission-card')].map((card) =>
        card.style.getPropertyValue('--time-gap')
      )
    setHostPage({ friends: ['2000'] })
    mockBackend({ submissions })
    const { unmount } = renderApp('/module/latest-submissions')
    await screen.findByText('post 0')
    expect(gaps()).toEqual(['', '', '4'])
    unmount()

    renderApp('/module/friends-submissions')
    await screen.findByText('post 0')
    expect(gaps()).toEqual(['', '', '4'])
  })

  it('shows a submission with the head of a comment, and where its text was cut', async () => {
    mockBackend({
      submissions: [
        rawSubmission({
          node_id: '900',
          node_name: 'long post',
          login: 'writer',
          node_content: 'the first part of it...',
        }),
        rawSubmission({ node_id: '901', node_name: 'short post', node_content: 'all of it' }),
      ],
    })
    renderApp('/module/latest-submissions')
    await screen.findByText('long post')

    const [long, short] = document.querySelectorAll('.submission-card')
    expect(long.querySelector('.comment-author')).toHaveTextContent('writer')
    expect(long.querySelector('.comment-content')).toHaveTextContent('the first part of it[...]')
    expect(screen.getByTitle('Read all of it')).toHaveAttribute('href', '#/id/900')
    expect(short.querySelector('.comment-content')).toHaveTextContent(/^all of it$/)
  })

  it('shows all fresh K', async () => {
    mockBackend({
      lastK: many(12, (i) => rawLastKItem({ node_id: `${900 + i}`, node_name: `fresh ${i}` })),
    })
    renderApp('/module/fresh-k')
    await screen.findByText('fresh 0')

    expect(count('.fs-entry')).toBe(12)
  })

  it('shows all hot nodes, but none that is not hot', async () => {
    mockBackend({
      submissions: many(38, (i) => {
        const parent = Math.floor(i / 3)
        return rawSubmission({
          node_id: `${900 + i}`,
          node_parent: `${400 + parent}`,
          parent_name: `place ${parent}`,
        })
      }),
    })
    renderApp('/module/hot-nodes')
    await screen.findByText('place 0')

    // 12 places with 3 submissions, and one with 2
    expect(count('.bookmark')).toBe(12)
  })

  it('shows all bookmarks visited in the last month', async () => {
    const pad = (n: number) => String(n).padStart(2, '0')
    const d = new Date(Date.now() - 3600_000)
    const lastVisit = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`
    mockBackend({
      bookmarks: [
        rawBookmarkCategory({
          children: many(14, (i) => ({
            id: `${500 + i}`,
            name: `book ${i}`,
            unread: i % 2,
            hasDescendants: false,
            lastVisit: i === 13 ? '2001-01-01 00:00:00' : lastVisit,
          })),
        }),
      ],
    })
    renderApp('/module/quick-bookmarks')
    await screen.findByText('book 0')

    expect(count('.bookmark')).toBe(13)
  })

  it('shows all single-user nodes', async () => {
    mockBackend({
      people: many(25, (i) =>
        rawPerson({ id: `${500 + i}`, name: `solo ${i}`, userId: `${i + 10}`, login: `u${i}` })
      ),
    })
    renderApp('/module/mpn')
    await screen.findByText(/solo.0$/)

    expect(count('.mpn-link')).toBe(25)
  })

  it('opens from its letter in the menu, and goes from one module to another', async () => {
    setStoredConfig({ 'home.latestSubmissionsMenu': true, 'home.freshKMenu': true })
    const backend = mockBackend({
      submissions: [rawSubmission({ node_name: 'a post' })],
      lastK: [rawLastKItem({ node_name: 'fresh one' })],
    })
    renderApp('/home')

    await userEvent.click(await screen.findByTitle('Latest Submissions'))
    expect(await screen.findByText('a post')).toBeInTheDocument()
    expect(screen.getByTitle('Latest Submissions')).toHaveClass('active')
    expect(document.title).toContain('Latest Submissions')
    // What Home loaded is used again
    expect(backend.gets(`${config.base}${config.templates.friendsSubmissions}`)).toHaveLength(1)

    await userEvent.click(screen.getByTitle('Fresh K'))
    expect(await screen.findByText('fresh one')).toBeInTheDocument()
    expect(screen.queryByText('a post')).not.toBeInTheDocument()
    expect(screen.getByTitle('Latest Submissions')).not.toHaveClass('active')
  })
})
