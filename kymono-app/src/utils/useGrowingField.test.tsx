import { useRef, useState } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useGrowingField } from './useGrowingField'

function Field({ initial = '', enabled }: { initial?: string; enabled?: boolean }) {
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  const { collapsed } = useGrowingField(ref, value, enabled)
  return (
    <>
      <textarea
        ref={ref}
        aria-label="field"
        className={collapsed ? 'collapsed' : ''}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button onClick={() => setValue('')}>clear</button>
    </>
  )
}

const field = () => screen.getByLabelText('field')

describe('useGrowingField', () => {
  it('is collapsed while empty, and opens when focused', async () => {
    render(<Field />)
    expect(field()).toHaveClass('collapsed')

    await userEvent.click(field())

    expect(field()).not.toHaveClass('collapsed')
  })

  it('stays open while there is text in it, focused or not', async () => {
    render(<Field />)
    await userEvent.type(field(), 'hi')
    act(() => field().blur())

    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(field()).not.toHaveClass('collapsed')
  })

  it('is open from the start with a draft in it', () => {
    render(<Field initial="draft" />)
    expect(field()).not.toHaveClass('collapsed')
  })

  it('collapses a moment after it is left empty, not at once', async () => {
    render(<Field />)
    await userEvent.click(field())
    act(() => field().blur())

    expect(field()).not.toHaveClass('collapsed')
    await waitFor(() => expect(field()).toHaveClass('collapsed'))
  })

  it('collapses once emptied without focus, as after sending', async () => {
    render(<Field initial="sent text" />)
    await userEvent.click(screen.getByText('clear'))

    expect(field()).not.toHaveClass('collapsed')
    await waitFor(() => expect(field()).toHaveClass('collapsed'))
  })

  it('gives its CSS the height of the text', async () => {
    render(<Field />)
    await userEvent.type(field(), 'hi')
    expect(field().style.getPropertyValue('--text-height')).not.toBe('')
  })

  it('does not measure text with more rows than it grows to, or very long', async () => {
    const copied = jest.spyOn(Node.prototype, 'cloneNode')
    const { unmount } = render(<Field initial={'row\n'.repeat(10)} />)
    expect(field().style.getPropertyValue('--text-height')).toBe('9999px')
    unmount()
    render(<Field initial={'word '.repeat(1001)} />)
    expect(field().style.getPropertyValue('--text-height')).toBe('9999px')
    expect(copied).not.toHaveBeenCalled()

    // Short again, it is measured again
    await userEvent.click(screen.getByText('clear'))
    await userEvent.type(field(), 'hi')
    expect(copied).toHaveBeenCalled()
    expect(field().style.getPropertyValue('--text-height')).not.toBe('9999px')
    copied.mockRestore()
  })

  it('measures ten rows of text', () => {
    const copied = jest.spyOn(Node.prototype, 'cloneNode')
    render(<Field initial={'row\n'.repeat(9) + 'row'} />)
    expect(copied).toHaveBeenCalled()
    copied.mockRestore()
  })

  it('leaves the field alone when it is off: never collapsed, nothing measured', async () => {
    render(<Field enabled={false} />)
    expect(field()).not.toHaveClass('collapsed')

    await userEvent.type(field(), 'hi')
    act(() => field().blur())
    await userEvent.click(screen.getByText('clear'))
    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(field()).not.toHaveClass('collapsed')
    expect(field().style.getPropertyValue('--text-height')).toBe('')
  })
})
