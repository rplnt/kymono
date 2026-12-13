import { foldText } from './highlight'
import { foldedText, hasEveryWord } from './textFilter'

describe('foldedText', () => {
  it('gives the text of an item without regard to case or accents', () => {
    const name = foldedText((item: { name: string }) => item.name)
    expect(name({ name: 'Žltý Kôň' })).toBe('zlty kon')
  })

  it('reads an item once, however often it is asked for', () => {
    const read = jest.fn((item: { name: string }) => item.name)
    const name = foldedText(read)
    const item = { name: 'Čaj' }
    expect([name(item), name(item), name({ name: 'Čaj' })]).toEqual(['caj', 'caj', 'caj'])
    expect(read).toHaveBeenCalledTimes(2)
  })
})

describe('hasEveryWord', () => {
  const text = foldText('Zimné pneumatiky\nzuzka')

  it('wants every word, each anywhere in the text', () => {
    expect(hasEveryWord(text, ['zuz', 'zimne'])).toBe(true)
    expect(hasEveryWord(text, ['zimne', 'letne'])).toBe(false)
  })

  it('has nothing against a text when there are no words', () => {
    expect(hasEveryWord(text, [])).toBe(true)
  })
})
