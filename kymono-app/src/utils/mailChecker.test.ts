import { deferred, mockBackend } from '@/test/mockBackend'
import type { MockResponse } from '@/test/mockBackend'
import { mailWasRead, startMailChecker } from './mailChecker'

const CHECK = '/ajax/check_new_mail.php'

/** Start the checker and wait for the answer to its first check. */
async function firstCount(body: MockResponse): Promise<jest.Mock> {
  const backend = mockBackend()
  backend.on(CHECK, () => body)
  const onCount = jest.fn()
  const stop = startMailChecker(onCount)
  await new Promise((resolve) => setTimeout(resolve, 0))
  stop()
  return onCount
}

describe('startMailChecker', () => {
  it('reports the count in front of the sender', async () => {
    expect(await firstCount({ body: '3;alice' })).toHaveBeenCalledWith(3)
  })

  it.each(['0;alice', ';', '', 'offline'])('reports no new mail for %p', async (body) => {
    expect(await firstCount({ body })).toHaveBeenCalledWith(0)
  })

  it('keeps the last count when the session is gone or the check fails', async () => {
    expect(await firstCount({ type: 'opaqueredirect' })).not.toHaveBeenCalled()
    expect(await firstCount({ status: 500 })).not.toHaveBeenCalled()
  })

  it('reports no new mail as soon as the mail was read, whatever a running check says', async () => {
    const backend = mockBackend()
    const answer = deferred<MockResponse>()
    backend.on(CHECK, () => answer.promise)
    const onCount = jest.fn()
    const stop = startMailChecker(onCount)

    mailWasRead()
    expect(onCount).toHaveBeenLastCalledWith(0)

    // Asked before the mail was read: the count is out of date
    answer.resolve({ body: '2;alice' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(onCount).toHaveBeenCalledTimes(1)
    stop()
  })
})
