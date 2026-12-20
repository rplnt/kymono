import { parseSubmission } from '@/utils/parse'
import { rawSubmission } from '@/test/fixtures'
import { timeGapsOf } from './timeGaps'

const at = (...times: string[]) =>
  times.map((time) => parseSubmission(rawSubmission({ node_created: `2026-03-07 ${time}` })))

describe('timeGapsOf', () => {
  it('gives a step for every whole 20 minutes since the one above', () => {
    expect(timeGapsOf(at('14:00:00', '13:31:00', '13:01:00', '12:00:00', '09:30:00'))).toEqual([
      0, 1, 1, 3, 7,
    ])
  })

  it('gives no more space than for 6 hours', () => {
    expect(timeGapsOf(at('23:00:00', '17:00:00', '02:00:00'))).toEqual([0, 18, 18])
  })

  it('takes the time either way, whatever the order', () => {
    expect(timeGapsOf(at('10:00:00', '11:00:00'))).toEqual([0, 3])
  })

  it('leaves no space where a time cannot be read', () => {
    const items = at('14:00:00', '12:00:00')
    items[1] = { ...items[1], createdAt: 'never' }
    expect(timeGapsOf(items)).toEqual([0, 0])
  })
})
