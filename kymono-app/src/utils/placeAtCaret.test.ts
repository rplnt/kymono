import { placeList } from './placeAtCaret'

describe('placeList', () => {
  it('puts the list under the line when it fits there', () => {
    expect(placeList(200, { above: 500, below: 200 })).toEqual({ side: 'below', maxHeight: null })
  })

  it('puts it over the line when only there it fits, as with a keyboard up', () => {
    expect(placeList(200, { above: 300, below: 120 })).toEqual({ side: 'above', maxHeight: null })
  })

  it('fits it to the side with more room when it fits on neither', () => {
    expect(placeList(200, { above: 90, below: 150 })).toEqual({ side: 'below', maxHeight: 150 })
    expect(placeList(200, { above: 150, below: 90 })).toEqual({ side: 'above', maxHeight: 150 })
  })

  it('never asks for less than no room', () => {
    expect(placeList(200, { above: -20, below: -10 })).toEqual({ side: 'below', maxHeight: 0 })
  })
})
