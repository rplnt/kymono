import { readHistoryState, writeHistoryState } from './historyStateStore'

const NONE: string[] | null = null
const drop = () => null
const list = (entry: string) => readHistoryState(entry, 'list', NONE)
const writeList = (entry: string, value: string[] | null = [entry]) =>
  writeHistoryState(entry, 'list', value, drop)
const writeLists = (count: number, prefix = 'other') => {
  for (let i = 0; i < count; i++) writeList(`${prefix} ${i}`)
}

describe('lists kept with history entries', () => {
  it('are dropped from all but the ten pages used last, which keep the rest of their state', () => {
    writeList('first')
    writeHistoryState('first', 'tab', 'my_k')
    writeLists(9)
    expect(list('first')).toEqual(['first'])

    // Reading it made it the one used last: the next to go is another
    writeList('eleventh')
    expect(list('first')).toEqual(['first'])
    expect(list('other 0')).toBeNull()

    writeLists(10, 'more')
    expect(list('first')).toBeNull()
    expect(readHistoryState('first', 'tab', 'k')).toBe('my_k')
  })

  it('do not give way to pages that have none', () => {
    writeList('first')
    for (let i = 0; i < 20; i++) {
      writeList(`empty ${i}`, null)
      writeHistoryState(`small ${i}`, 'tab', 'k')
    }
    expect(list('first')).toEqual(['first'])
  })

  it('are all dropped from a page that has more than one', () => {
    writeList('first')
    writeHistoryState<string[]>('first', 'matches', ['a'], () => [])
    writeLists(10)
    expect(list('first')).toBeNull()
    expect(readHistoryState('first', 'matches', ['x'])).toEqual([])
  })
})
