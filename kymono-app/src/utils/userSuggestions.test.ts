import type { NodeComment, NodeData } from '@/types'
import { completeTag, nodeAuthors, openTag, suggestUsers } from './userSuggestions'

const user = (userId: string, login: string) => ({ userId, login })

describe('openTag', () => {
  /** The tag open where `|` stands in the text */
  const at = (marked: string) => openTag(marked.replace('|', ''), marked.indexOf('|'))

  it('finds the name typed after a @@ that nothing closed', () => {
    expect(at('@@|')).toEqual({ start: 2, name: '' })
    expect(at('@@zuz|')).toEqual({ start: 2, name: 'zuz' })
    expect(at('hi @@tichy l|')).toEqual({ start: 5, name: 'tichy l' })
  })

  it('takes the name up to the caret, whatever follows it', () => {
    expect(at('@@zu|zka@@ wrote')).toEqual({ start: 2, name: 'zu' })
  })

  it('finds none outside a tag', () => {
    for (const text of ['|', 'no tag|', '@|', '@|@', '|@@zuz', '@@zuzka@@|', '@@zuzka@@ and|']) {
      expect(at(text)).toBeNull()
    }
  })

  it('finds the one that is open after others were closed', () => {
    expect(at('@@a@@ and @@b|')).toEqual({ start: 12, name: 'b' })
  })

  it('takes the first @ of a closing tag as part of the name', () => {
    expect(at('@@zuzka@|')).toEqual({ start: 2, name: 'zuzka@' })
    expect(at('@@zuzka@|@')).toEqual({ start: 2, name: 'zuzka@' })
  })

  it('does not carry a tag over the end of a line', () => {
    expect(at('@@zuz\nnext|')).toBeNull()
    expect(at('@@zuz\n@@kap|')).toEqual({ start: 8, name: 'kap' })
  })
})

describe('completeTag', () => {
  /** Finishes the tag open where `|` stands as the given login; `|` marks the caret after */
  const complete = (marked: string, login: string) => {
    const text = marked.replace('|', '')
    const caret = marked.indexOf('|')
    const done = completeTag(text, openTag(text, caret)!, caret, login)
    return done.text.slice(0, done.caret) + '|' + done.text.slice(done.caret)
  }

  it('writes the login in place of what was typed and closes the tag', () => {
    expect(complete('@@zu|', 'zuzka')).toBe('@@zuzka@@|')
    expect(complete('hi @@| there', 'tichy les')).toBe('hi @@tichy les@@| there')
  })

  it('keeps a closing tag that already follows', () => {
    expect(complete('hi @@zu|@@ there', 'zuzka')).toBe('hi @@zuzka@@| there')
  })
})

describe('suggestUsers', () => {
  const authors = [user('1', 'zuzka'), user('2', 'kapor'), user('3', 'Žužu')]
  const online = [user('4', 'azuz'), user('1', 'zuzka'), user('5', 'zuzana')]
  const logins = (typed: string, limit?: number) =>
    suggestUsers(typed, [authors, online], limit).map((u) => u.login)

  it('offers everyone once while nothing is typed, in the order of the lists', () => {
    expect(logins('')).toEqual(['zuzka', 'kapor', 'Žužu', 'azuz', 'zuzana'])
  })

  it('puts logins that start with what was typed before those that only have it', () => {
    expect(logins('zu')).toEqual(['zuzka', 'Žužu', 'zuzana', 'azuz'])
  })

  it('compares without case and accents', () => {
    expect(logins('ŽUŽU')).toEqual(['Žužu'])
    expect(logins('zuzu')).toEqual(['Žužu'])
  })

  it('offers no more than asked for', () => {
    expect(logins('', 2)).toEqual(['zuzka', 'kapor'])
  })

  it('offers no one when no login has what was typed', () => {
    expect(logins('zuzka@')).toEqual([])
  })
})

describe('nodeAuthors', () => {
  const comment = (creatorId: string, owner: string) => ({ creatorId, owner }) as NodeComment
  const node = { creatorId: '9', owner: 'topic' } as NodeData

  it('lists the author of the node, then the commenters by how much they wrote', () => {
    const comments = [
      comment('1', 'a'),
      comment('2', 'b'),
      comment('2', 'b'),
      comment('9', 'topic'),
    ]
    expect(nodeAuthors(node, comments).map((u) => u.login)).toEqual(['topic', 'b', 'a'])
  })

  it('lists the commenters alone while there is no node', () => {
    expect(nodeAuthors(null, [comment('1', 'a')])).toEqual([{ userId: '1', login: 'a' }])
  })
})
