import { REPLY_DRAFT_TTL_MS, clearReplyDraft, loadReplyDraft, saveReplyDraft } from './replyDrafts'

const KEY = 'kymono.replyDrafts'
const stored = () => JSON.parse(localStorage.getItem(KEY) || '{}')

describe('reply drafts', () => {
  afterEach(() => jest.useRealTimers())

  it('returns nothing for a node without a draft', () => {
    expect(loadReplyDraft('500')).toBeNull()
  })

  it('keeps a draft per node', () => {
    saveReplyDraft('500', 'a title', 'for 500')
    saveReplyDraft('600', '', 'for 600')

    expect(loadReplyDraft('500')).toMatchObject({ title: 'a title', content: 'for 500' })
    expect(loadReplyDraft('600')).toMatchObject({ title: '', content: 'for 600' })
    expect(loadReplyDraft('700')).toBeNull()
  })

  it('removes the draft once the reply is emptied', () => {
    saveReplyDraft('500', '', 'text')
    saveReplyDraft('500', '', '')

    expect(loadReplyDraft('500')).toBeNull()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('clears only the given node', () => {
    saveReplyDraft('500', '', 'for 500')
    saveReplyDraft('600', '', 'for 600')

    clearReplyDraft('500')

    expect(loadReplyDraft('500')).toBeNull()
    expect(loadReplyDraft('600')).not.toBeNull()
  })

  it('expires a draft after the TTL, counted from its last edit', () => {
    jest.useFakeTimers()
    saveReplyDraft('500', '', 'first')
    jest.advanceTimersByTime(REPLY_DRAFT_TTL_MS - 1000)
    saveReplyDraft('500', '', 'first, edited')

    jest.advanceTimersByTime(REPLY_DRAFT_TTL_MS - 1000)
    expect(loadReplyDraft('500')).toMatchObject({ content: 'first, edited' })

    jest.advanceTimersByTime(1000)
    expect(loadReplyDraft('500')).toBeNull()
  })

  it('drops the expired drafts of other nodes when looking one up', () => {
    const now = Date.now()
    localStorage.setItem(
      KEY,
      JSON.stringify({
        '500': { title: '', content: 'old', savedAt: now - REPLY_DRAFT_TTL_MS },
        '600': { title: '', content: 'fresh', savedAt: now },
      })
    )

    loadReplyDraft('700')

    expect(Object.keys(stored())).toEqual(['600'])
  })

  it('survives unreadable storage', () => {
    localStorage.setItem(KEY, '{not json')
    expect(loadReplyDraft('500')).toBeNull()

    localStorage.setItem(KEY, JSON.stringify({ '500': 'nonsense', '600': { content: 'x' } }))
    expect(loadReplyDraft('500')).toBeNull()

    saveReplyDraft('500', '', 'text')
    expect(loadReplyDraft('500')).toMatchObject({ content: 'text' })
    expect(Object.keys(stored())).toEqual(['500'])
  })
})
