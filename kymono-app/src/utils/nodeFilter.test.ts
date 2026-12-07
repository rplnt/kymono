import { rawChild } from '@/test/fixtures'
import { indexForNarrowing, narrowMatches, narrowWords, parseFilterInput } from './nodeFilter'
import { parseChildJson } from './parse'

describe('parseFilterInput', () => {
  it('takes plain words as text to look for in title and content', () => {
    expect(parseFilterInput('  winter tyres ')).toEqual({ kind: 'text', value: 'winter tyres' })
  })

  it('takes @@name@@ as a user, spaces in the name included', () => {
    expect(parseFilterInput('@@zuzka@@')).toEqual({ kind: 'user', value: 'zuzka' })
    expect(parseFilterInput(' @@tichy les@@ ')).toEqual({ kind: 'user', value: 'tichy les' })
  })

  it('has nothing to look for in an empty field', () => {
    expect(parseFilterInput('   ')).toEqual({ kind: 'empty' })
  })

  it('waits for a name that is still being typed', () => {
    for (const typed of ['@@', '@@zuz', '@@zuzka@', '@@@@', '@@ @@']) {
      expect(parseFilterInput(typed)).toEqual({ kind: 'unfinished' })
    }
  })

  it('does not take a name and text together', () => {
    for (const typed of ['@@zuzka@@ tyres', 'tyres @@zuzka@@', '@@a@@ @@b@@', 'tyres @@zuz']) {
      expect(parseFilterInput(typed)).toEqual({ kind: 'both' })
    }
  })

  it('leaves a single @ to the text', () => {
    expect(parseFilterInput('mail me @ home')).toEqual({ kind: 'text', value: 'mail me @ home' })
  })
})

describe('narrowMatches', () => {
  const matches = [
    { node_id: '1', node_name: 'Studded tyres?', node_content: 'worth it?', login: 'zuzka' },
    { node_id: '2', node_name: 'lights', node_content: 'Lezení <b>v zime</b>', login: 'kapor' },
    {
      node_id: '3',
      node_name: 'salt',
      node_content: '<a href="/id/5/tyres">a list</a> of things',
      login: 'Zuzka2',
    },
  ].map((child) => parseChildJson(rawChild(child)))
  const index = indexForNarrowing(matches)
  const ids = (typed: string) => narrowMatches(index, typed).map((c) => c.id)

  it('keeps every match while nothing is typed', () => {
    expect(ids('')).toEqual(['1', '2', '3'])
    expect(ids('   ')).toEqual(['1', '2', '3'])
  })

  it('looks in the title, the content and the name of the author', () => {
    expect(ids('studded')).toEqual(['1'])
    expect(ids('things')).toEqual(['3'])
    expect(ids('kapor')).toEqual(['2'])
  })

  it('makes no difference between cases or accents', () => {
    expect(ids('ZUZKA')).toEqual(['1', '3'])
    expect(ids('lezeni')).toEqual(['2'])
  })

  it('looks in the text that is read, not in the markup around it', () => {
    expect(ids('tyres')).toEqual(['1'])
    expect(ids('href')).toEqual([])
    expect(ids('zime')).toEqual(['2'])
  })

  it('wants every word, each wherever it is', () => {
    expect(ids('zuzka worth')).toEqual(['1'])
    expect(ids('zuzka lights')).toEqual([])
  })

  it('gives the words that were typed, for marking them', () => {
    expect(narrowWords('  zuzka   worth ')).toEqual(['zuzka', 'worth'])
    expect(narrowWords(' ')).toEqual([])
  })
})
