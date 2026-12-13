import { DRAFT_TTL_MS } from './drafts'
import { clearMailDraft, loadMailDraft, saveMailDraft } from './mailDrafts'
import { loadReplyDraft, saveReplyDraft } from './replyDrafts'

const KEY = 'kymono.mailDrafts'

describe('mail drafts', () => {
  afterEach(() => jest.useRealTimers())

  it('keeps a draft per user, and none where nothing was typed', () => {
    saveMailDraft('2000', 'to alice')
    saveMailDraft('3000', 'to bob')

    expect(loadMailDraft('2000')).toBe('to alice')
    expect(loadMailDraft('3000')).toBe('to bob')
    expect(loadMailDraft('4000')).toBe('')
  })

  it('removes the draft once the mail is emptied, or cleared', () => {
    saveMailDraft('2000', 'text')
    saveMailDraft('2000', '')
    expect(localStorage.getItem(KEY)).toBeNull()

    saveMailDraft('2000', 'text')
    saveMailDraft('3000', 'other')
    clearMailDraft('2000')
    expect(loadMailDraft('2000')).toBe('')
    expect(loadMailDraft('3000')).toBe('other')
  })

  it('expires a draft 15 minutes after its last edit', () => {
    jest.useFakeTimers()
    saveMailDraft('2000', 'first')
    jest.advanceTimersByTime(DRAFT_TTL_MS - 1000)
    saveMailDraft('2000', 'first, edited')

    jest.advanceTimersByTime(DRAFT_TTL_MS - 1000)
    expect(loadMailDraft('2000')).toBe('first, edited')

    jest.advanceTimersByTime(1000)
    expect(loadMailDraft('2000')).toBe('')
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('is apart from the reply to a node with the same id', () => {
    saveMailDraft('2000', 'a mail')
    saveReplyDraft('2000', '', 'a reply')

    expect(loadMailDraft('2000')).toBe('a mail')
    expect(loadReplyDraft('2000')).toMatchObject({ content: 'a reply' })
  })

  it('survives unreadable storage', () => {
    localStorage.setItem(KEY, '{not json')
    expect(loadMailDraft('2000')).toBe('')

    localStorage.setItem(KEY, JSON.stringify({ '2000': 'nonsense', '3000': { savedAt: 1 } }))
    expect(loadMailDraft('2000')).toBe('')
    expect(loadMailDraft('3000')).toBe('')
  })
})
