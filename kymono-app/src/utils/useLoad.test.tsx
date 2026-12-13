import { act, renderHook, waitFor } from '@testing-library/react'
import { deferred } from '@/test/mockBackend'
import { useLoad } from './useLoad'

const failure = 'Failed to load it'

describe('useLoad', () => {
  it('loads when the page opens, and tells an answer from a failure', async () => {
    const fetch = jest.fn().mockResolvedValue('first')
    const onLoaded = jest.fn()
    const { result } = renderHook(() => useLoad(fetch, { failure, onLoaded }))
    expect(result.current).toMatchObject({ data: null, loading: true, error: null })

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current).toMatchObject({ data: 'first', error: null, version: 1 })
    expect(fetch).toHaveBeenCalledWith(false)
    expect(onLoaded).toHaveBeenCalledWith('first')

    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    fetch.mockRejectedValueOnce(new Error('no such thing'))
    await act(() => result.current.reload({ force: true }))
    expect(fetch).toHaveBeenLastCalledWith(true)
    expect(result.current).toMatchObject({ data: null, loading: false, error: 'no such thing' })

    // Without a message of its own, the failure is called what the page calls it
    fetch.mockRejectedValueOnce('nope')
    await act(() => result.current.reload())
    expect(result.current.error).toBe(failure)
    error.mockRestore()
  })

  it('starts a reload from a spinner, unless it is a quiet one', async () => {
    const fetch = jest.fn().mockResolvedValue({ name: 'first', seen: 1 })
    const merge = (shown: { seen: number }, loaded: { name: string }) => ({
      ...loaded,
      seen: shown.seen,
    })
    const { result } = renderHook(() => useLoad(fetch, { failure, merge }))
    await waitFor(() => expect(result.current.loading).toBe(false))

    const second = deferred<{ name: string; seen: number }>()
    fetch.mockReturnValueOnce(second.promise)
    act(() => void result.current.reload({ quiet: true }))
    expect(result.current).toMatchObject({ data: { name: 'first' }, loading: false })
    await act(async () => second.resolve({ name: 'second', seen: 2 }))
    // What a quiet reload keeps of what was shown is up to the page
    expect(result.current).toMatchObject({ data: { name: 'second', seen: 1 }, version: 2 })

    const third = deferred<{ name: string; seen: number }>()
    fetch.mockReturnValueOnce(third.promise)
    act(() => void result.current.reload())
    expect(result.current).toMatchObject({ data: null, loading: true })
    await act(async () => third.resolve({ name: 'third', seen: 3 }))
    expect(result.current.data).toEqual({ name: 'third', seen: 3 })
  })

  it('loads anew for another fetch, and drops the answer to the one before', async () => {
    const slow = deferred<string>()
    const fetches = { a: () => slow.promise, b: () => Promise.resolve('b') }
    const onLoaded = jest.fn()
    const { result, rerender } = renderHook(
      ({ which }: { which: 'a' | 'b' }) => useLoad(fetches[which], { failure, onLoaded }),
      { initialProps: { which: 'a' } }
    )

    rerender({ which: 'b' })
    // At once, not a render later: nothing of the fetch before is shown for this one
    expect(result.current).toMatchObject({ data: null, loading: true })
    await waitFor(() => expect(result.current.data).toBe('b'))

    await act(async () => slow.resolve('a'))
    expect(result.current.data).toBe('b')
    expect(onLoaded).toHaveBeenCalledTimes(1)
  })

  it('shows nothing of the fetch before while another one loads', async () => {
    const next = deferred<string>()
    const fetches = { a: () => Promise.resolve('a'), b: () => next.promise }
    const { result, rerender } = renderHook(
      ({ which }: { which: 'a' | 'b' }) => useLoad(fetches[which], { failure }),
      { initialProps: { which: 'a' } }
    )
    await waitFor(() => expect(result.current.data).toBe('a'))

    rerender({ which: 'b' })
    expect(result.current).toMatchObject({ data: null, loading: true, error: null })
    await act(async () => next.resolve('b'))
    expect(result.current).toMatchObject({ data: 'b', loading: false })
  })

  it('ignores an answer that comes after the page was left', async () => {
    const slow = deferred<string>()
    const onLoaded = jest.fn()
    const { unmount } = renderHook(() => useLoad(() => slow.promise, { failure, onLoaded }))
    unmount()
    await act(async () => slow.resolve('late'))
    expect(onLoaded).not.toHaveBeenCalled()
  })

  it('takes what was read some other way', async () => {
    const fetch = jest.fn().mockResolvedValue('loaded')
    const { result } = renderHook(() => useLoad(fetch, { failure }))
    await waitFor(() => expect(result.current.data).toBe('loaded'))
    act(() => result.current.setData('written'))
    expect(result.current.data).toBe('written')
  })

  it('drops what is still on its way for what was read some other way', async () => {
    const fetch = jest.fn().mockResolvedValue('loaded')
    const onLoaded = jest.fn()
    const { result } = renderHook(() => useLoad(fetch, { failure, onLoaded }))
    await waitFor(() => expect(result.current.data).toBe('loaded'))

    const slow = deferred<string>()
    fetch.mockReturnValueOnce(slow.promise)
    act(() => void result.current.reload())
    expect(result.current).toMatchObject({ data: null, loading: true })

    // It was asked for before this was read, so this is the later of the two
    act(() => result.current.setData('written'))
    expect(result.current).toMatchObject({ data: 'written', loading: false, error: null })
    await act(async () => slow.resolve('asked for earlier'))
    expect(result.current.data).toBe('written')
    expect(onLoaded).toHaveBeenCalledTimes(1)
  })
})
