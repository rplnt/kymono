import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawVisitor, TEST_USER_ID } from '@/test/fixtures'
import type { RawVisitor } from '@/utils/parse'
import { renderApp, setHostPage } from '@/test/render'

/** A server timestamp ("YYYY-MM-DD HH:MM:SS", local time) this many minutes ago */
function minutesAgo(minutes: number): string {
  const d = new Date(Date.now() - minutes * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

const DAY = 24 * 60

// As the server lists them: the latest visit first
const visitors: RawVisitor[] = [
  rawVisitor({ userId: '2001', login: 'bob', lastVisit: minutesAgo(5), visits: '3' }),
  rawVisitor({
    userId: '2002',
    login: 'Alice',
    lastVisit: minutesAgo(3 * DAY),
    visits: '40',
    unread: '7',
    booked: true,
  }),
  rawVisitor({
    userId: '2003',
    login: 'carol',
    lastVisit: minutesAgo(60 * DAY),
    visits: 12,
    givenK: true,
    permission: 'op',
  }),
]

const backendWith = (list: RawVisitor[] = visitors) =>
  mockBackend({
    nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum' }) },
    visitors: { '500': list },
  })

const logins = () =>
  Array.from(document.querySelectorAll('.stats-row .stats-login')).map((a) => a.textContent)

const sortButton = (name: string) =>
  within(screen.getByRole('group', { name: 'Sort by' })).getByRole('button', {
    name: new RegExp(`^${name}`),
  })

async function openStats(list?: RawVisitor[]) {
  const backend = backendWith(list)
  renderApp('/stats/500')
  await screen.findByRole('heading', { name: 'Some forum' })
  return backend
}

describe('Stats page', () => {
  afterEach(() => jest.restoreAllMocks())

  it("reads the node's stats from the stats template", async () => {
    const backend = await openStats()

    expect(backend.gets('/id/500/9353796')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Some forum' })).toHaveAttribute('href', '#/id/500')
  })

  it('lists who has been in the node, the latest visit first', async () => {
    await openStats()

    expect(logins()).toEqual(['bob', 'Alice', 'carol'])
    expect(sortButton('last visit')).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows for each user their visits, what is new for them, and whether they booked or gave K', async () => {
    await openStats()

    const row = (login: string) =>
      screen.getByRole('link', { name: login }).closest('.stats-row') as HTMLElement
    expect(within(row('Alice')).getByText('40×')).toBeInTheDocument()
    expect(within(row('Alice')).getByTitle('New since their last visit')).toHaveTextContent('7')
    expect(within(row('Alice')).getByRole('img', { name: 'booked' })).toBeInTheDocument()
    expect(within(row('carol')).getByText('K')).toBeInTheDocument()
    expect(within(row('carol')).getByRole('img', { name: 'op' })).toBeInTheDocument()
    expect(within(row('bob')).queryByTitle('New since their last visit')).not.toBeInTheDocument()
    expect(row('bob').querySelector('a')).toHaveAttribute('href', '#/id/2001')
  })

  it('sums up the node', async () => {
    await openStats()

    expect(screen.getByText('3 users · 55 visits · 1 booked · 1 gave K')).toBeInTheDocument()
  })

  it('sorts by visits, and the other way round on a second click', async () => {
    await openStats()

    await userEvent.click(sortButton('visits'))
    expect(logins()).toEqual(['Alice', 'carol', 'bob'])

    await userEvent.click(sortButton('visits'))
    expect(logins()).toEqual(['bob', 'carol', 'Alice'])
    expect(sortButton('visits')).toHaveAccessibleName('visits ascending')
  })

  it('sorts by name from A, whatever the case', async () => {
    await openStats()

    await userEvent.click(sortButton('name'))

    expect(logins()).toEqual(['Alice', 'bob', 'carol'])
  })

  it('sorts by what is new for them', async () => {
    await openStats()

    await userEvent.click(sortButton('new'))

    expect(logins()[0]).toBe('Alice')
  })

  it('filters by name as it is typed', async () => {
    await openStats()

    await userEvent.type(screen.getByLabelText('Filter users'), 'AR')

    expect(logins()).toEqual(['carol'])
    expect(screen.getByText('1 of 3 users')).toBeInTheDocument()
  })

  it('filters by name without regard to accents', async () => {
    await openStats([
      rawVisitor({ userId: '2001', login: 'Čučoriedka', lastVisit: minutesAgo(1) }),
      rawVisitor({ userId: '2002', login: 'cucak', lastVisit: minutesAgo(2) }),
      rawVisitor({ userId: '2003', login: 'bob', lastVisit: minutesAgo(3) }),
    ])

    await userEvent.type(screen.getByLabelText('Filter users'), 'cuc')
    expect(logins()).toEqual(['Čučoriedka', 'cucak'])

    await userEvent.clear(screen.getByLabelText('Filter users'))
    await userEvent.type(screen.getByLabelText('Filter users'), 'ČUČ')
    expect(logins()).toEqual(['Čučoriedka', 'cucak'])
  })

  it('filters by user id as it is typed', async () => {
    await openStats()
    const field = screen.getByLabelText('Filter users')

    await userEvent.type(field, '200')
    expect(logins()).toEqual(['bob', 'Alice', 'carol'])

    await userEvent.type(field, '2')
    expect(logins()).toEqual(['Alice'])
  })

  it('narrows to those who booked, or who gave K', async () => {
    await openStats()
    const flag = (name: string) => screen.getByRole('button', { name, pressed: false })

    await userEvent.click(flag('booked'))
    expect(logins()).toEqual(['Alice'])

    await userEvent.click(screen.getByRole('button', { name: 'booked', pressed: true }))
    await userEvent.click(flag('gave K'))
    expect(logins()).toEqual(['carol'])

    await userEvent.click(flag('booked'))
    expect(screen.getByText('Nobody matches')).toBeInTheDocument()
  })

  it('narrows to everybody with a role in the node', async () => {
    await openStats([...visitors, rawVisitor({ userId: '2004', login: 'dan', permission: 'ban' })])

    await userEvent.click(screen.getByRole('button', { name: 'access' }))

    expect(logins()).toEqual(['carol', 'dan'])
  })

  it('lists by role while access is on, until a sort is chosen', async () => {
    await openStats([
      rawVisitor({ userId: '2001', login: 'gone', permission: 'ban', lastVisit: minutesAgo(1) }),
      rawVisitor({ userId: '2002', login: 'helper', permission: 'op', lastVisit: minutesAgo(2) }),
      rawVisitor({ userId: '2003', login: 'nobody', permission: '', lastVisit: minutesAgo(3) }),
      rawVisitor({ userId: '2004', login: 'boss', permission: 'master', lastVisit: minutesAgo(4) }),
      rawVisitor({
        userId: '2005',
        login: 'quiet',
        permission: 'silence',
        lastVisit: minutesAgo(5),
      }),
      rawVisitor({
        userId: '2006',
        login: 'reader',
        permission: 'access',
        lastVisit: minutesAgo(6),
      }),
    ])
    const access = () => screen.getByRole('button', { name: 'access' })

    await userEvent.click(access())
    expect(logins()).toEqual(['boss', 'helper', 'reader', 'quiet', 'gone'])
    // No sort of the bar is in use meanwhile
    for (const name of ['last visit', 'visits', 'new', 'name']) {
      expect(sortButton(name)).toHaveAttribute('aria-pressed', 'false')
    }

    // A sort chosen replaces it, starting its own way; the filter stays
    await userEvent.click(sortButton('last visit'))
    expect(logins()).toEqual(['gone', 'helper', 'boss', 'quiet', 'reader'])
    expect(sortButton('last visit')).toHaveAccessibleName('last visit descending')

    // Off and on again lists by role again
    await userEvent.click(access())
    await userEvent.click(access())
    expect(logins()).toEqual(['boss', 'helper', 'reader', 'quiet', 'gone'])

    // And off, the sort chosen before is back
    await userEvent.click(access())
    expect(logins()).toEqual(['gone', 'helper', 'nobody', 'boss', 'quiet', 'reader'])
  })

  it('shows each role as an icon, and fades who is silenced or banned', async () => {
    await openStats([
      rawVisitor({ userId: '2001', login: 'boss', permission: 'master' }),
      rawVisitor({ userId: '2002', login: 'quiet', permission: 'silence' }),
      rawVisitor({ userId: '2003', login: 'gone', permission: 'ban' }),
      rawVisitor({ userId: '2004', login: 'odd', permission: 'something' }),
    ])
    const row = (login: string) =>
      screen.getByRole('link', { name: login }).closest('.stats-row') as HTMLElement

    expect(within(row('boss')).getByRole('img', { name: 'master' })).toBeInTheDocument()
    expect(within(row('quiet')).getByRole('img', { name: 'silence' })).toBeInTheDocument()
    expect(within(row('gone')).getByRole('img', { name: 'ban' })).toBeInTheDocument()
    // A role the app has no icon for is shown as its word
    expect(within(row('odd')).getByText('something')).toBeInTheDocument()
    expect(row('quiet')).toHaveClass('level-silence')
    expect(row('gone')).toHaveClass('level-ban')
    expect(row('boss')).not.toHaveClass('level-silence')
  })

  it('narrows to friends', async () => {
    setHostPage({ friends: ['2003'] })
    await openStats()

    await userEvent.click(screen.getByRole('button', { name: 'friends' }))

    expect(logins()).toEqual(['carol'])
    expect(screen.getByRole('link', { name: 'carol' })).toHaveClass('is-friend')
  })

  it('marks the signed-in user', async () => {
    await openStats([rawVisitor({ userId: TEST_USER_ID, login: 'me' })])

    expect(screen.getByRole('link', { name: 'me' })).toHaveClass('is-self')
  })

  it('narrows to those who visited within a time range', async () => {
    await openStats()
    const range = () => screen.getByRole('button', { name: /^visited in/ })

    expect(range()).toHaveTextContent('ALL')
    await userEvent.click(range()) // 24H
    expect(logins()).toEqual(['bob'])
    await userEvent.click(range()) // 1W
    expect(logins()).toEqual(['bob', 'Alice'])
  })

  it('shows a long list a part at a time', async () => {
    // A page far longer than the window, so nothing is revealed by scrolling alone
    jest.spyOn(document.body, 'offsetHeight', 'get').mockReturnValue(100_000)
    const many = Array.from({ length: 250 }, (_, i) =>
      rawVisitor({ userId: String(3000 + i), login: `user${i}`, lastVisit: minutesAgo(i) })
    )
    await openStats(many)

    expect(logins()).toHaveLength(100)
    await userEvent.click(screen.getByRole('button', { name: 'display next (150 remaining)' }))
    expect(logins()).toHaveLength(200)
  })

  it('has an arrow to the node beside its name, also when opened by its address', async () => {
    await openStats([])
    expect(screen.getByRole('link', { name: 'Some forum' })).toHaveAttribute('href', '#/id/500')

    await userEvent.click(screen.getByRole('button', { name: 'Back to the node' }))

    await waitFor(() => expect(window.location.hash).toBe('#/id/500'))
  })

  it('says so when nobody has been there', async () => {
    await openStats([])

    expect(screen.getByText('Nobody has been here')).toBeInTheDocument()
  })

  it('says so when the node may not be seen', async () => {
    mockBackend({})
    renderApp('/stats/500')

    expect(
      await screen.findByText("you don't have permissions for viewing this data node")
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })
})
