import { foldText, markInHtml, splitMatches } from './highlight'

describe('foldText', () => {
  it('drops case and accents, which is how texts are compared', () => {
    expect(foldText('Lezenie na Ťažkých SKALÁCH')).toBe('lezenie na tazkych skalach')
  })
})

describe('splitMatches', () => {
  it('cuts a text into the parts that match and the parts between, whatever the case', () => {
    expect(splitMatches('Tyres and more tyres', ['tyres'])).toEqual([
      { text: 'Tyres', match: true },
      { text: ' and more ', match: false },
      { text: 'tyres', match: true },
    ])
  })

  it('matches whatever the accents, on either side', () => {
    expect(splitMatches('Lezení na skalách', ['lezeni'])).toEqual([
      { text: 'Lezení', match: true },
      { text: ' na skalách', match: false },
    ])
    expect(splitMatches('lezeni na skalach', ['skalách'])).toEqual([
      { text: 'lezeni na ', match: false },
      { text: 'skalach', match: true },
    ])
  })

  it('takes a term literally', () => {
    expect(splitMatches('is 1+1 (really) 2?', ['1+1 (really)'])).toEqual([
      { text: 'is ', match: false },
      { text: '1+1 (really)', match: true },
      { text: ' 2?', match: false },
    ])
  })

  it('matches any of several terms, and joins matches that overlap', () => {
    expect(splitMatches('winter tyres, studded', ['tyres', 'stud'])).toEqual([
      { text: 'winter ', match: false },
      { text: 'tyres', match: true },
      { text: ', ', match: false },
      { text: 'stud', match: true },
      { text: 'ded', match: false },
    ])
    expect(splitMatches('studded', ['stud', 'udde'])).toEqual([
      { text: 'studde', match: true },
      { text: 'd', match: false },
    ])
  })

  it('leaves the text whole when nothing matches or nothing is looked for', () => {
    expect(splitMatches('lights', ['tyres'])).toEqual([{ text: 'lights', match: false }])
    expect(splitMatches('lights', [])).toEqual([{ text: 'lights', match: false }])
    expect(splitMatches('lights', [''])).toEqual([{ text: 'lights', match: false }])
  })
})

describe('markInHtml', () => {
  it('marks the terms in the text', () => {
    expect(markInHtml('Winter <b>tyres</b>, wide Tyres', ['tyres', 'wide'])).toBe(
      'Winter <b><mark>tyres</mark></b>, <mark>wide</mark> <mark>Tyres</mark>'
    )
  })

  it('leaves the markup itself alone', () => {
    const html = '<a href="/tyres/list">a list</a><img src="tyres.png">'
    expect(markInHtml(html, ['tyres'])).toBe(html)
  })

  it('keeps escaped text escaped', () => {
    expect(markInHtml('1 &lt; 2 tyres', ['tyres'])).toBe('1 &lt; 2 <mark>tyres</mark>')
  })

  it('returns the html as it is when nothing is looked for', () => {
    expect(markInHtml('<B>tyres</B>', [])).toBe('<B>tyres</B>')
  })
})
