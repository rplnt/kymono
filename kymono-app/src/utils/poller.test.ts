import { startPoller } from './poller'

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}
// Let the async check settle so the next run gets scheduled
const flush = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

describe('startPoller', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => {
    setHidden(false)
    jest.useRealTimers()
  })

  it('runs immediately and then once per interval', async () => {
    const check = jest.fn().mockResolvedValue(undefined)
    const stop = startPoller(check, 1000)
    await flush()
    expect(check).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(1000)
    await flush()
    jest.advanceTimersByTime(1000)
    await flush()
    expect(check).toHaveBeenCalledTimes(3)
    stop()
  })

  it('waits with the first run when told to, and keeps the interval from then on', async () => {
    const check = jest.fn().mockResolvedValue(undefined)
    const stop = startPoller(check, 1000, 400)
    await flush()
    expect(check).not.toHaveBeenCalled()

    jest.advanceTimersByTime(400)
    await flush()
    expect(check).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(1000)
    await flush()
    expect(check).toHaveBeenCalledTimes(2)
    stop()
  })

  it('makes a delayed first run as soon as the tab is visible again if it is overdue', async () => {
    const check = jest.fn().mockResolvedValue(undefined)
    const stop = startPoller(check, 1000, 400)

    setHidden(true)
    jest.advanceTimersByTime(5000)
    await flush()
    expect(check).not.toHaveBeenCalled()

    setHidden(false)
    await flush()
    expect(check).toHaveBeenCalledTimes(1)
    stop()
  })

  it('keeps polling after a failed check', async () => {
    const check = jest.fn().mockRejectedValue(new Error('offline'))
    const stop = startPoller(check, 1000)
    await flush()

    jest.advanceTimersByTime(1000)
    await flush()
    expect(check).toHaveBeenCalledTimes(2)
    stop()
  })

  it('stops when asked', async () => {
    const check = jest.fn().mockResolvedValue(undefined)
    const stop = startPoller(check, 1000)
    await flush()

    stop()
    jest.advanceTimersByTime(5000)
    await flush()
    expect(check).toHaveBeenCalledTimes(1)
  })

  it('does not poll while the tab is hidden', async () => {
    const check = jest.fn().mockResolvedValue(undefined)
    const stop = startPoller(check, 1000)
    await flush()

    setHidden(true)
    jest.advanceTimersByTime(10_000)
    await flush()
    expect(check).toHaveBeenCalledTimes(1)
    stop()
  })

  it('catches up as soon as the tab is visible again if a check is overdue', async () => {
    const check = jest.fn().mockResolvedValue(undefined)
    const stop = startPoller(check, 1000)
    await flush()
    setHidden(true)
    jest.advanceTimersByTime(10_000)

    setHidden(false)
    await flush()
    expect(check).toHaveBeenCalledTimes(2)
    stop()
  })

  it('waits out the rest of the interval after a brief trip to another tab', async () => {
    const check = jest.fn().mockResolvedValue(undefined)
    const stop = startPoller(check, 1000)
    await flush()
    jest.advanceTimersByTime(300)
    setHidden(true)
    jest.advanceTimersByTime(200)

    setHidden(false)
    await flush()
    expect(check).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(500)
    await flush()
    expect(check).toHaveBeenCalledTimes(2)
    stop()
  })
})
