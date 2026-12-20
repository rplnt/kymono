import { useRef, useState } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useGrowingField } from './useGrowingField'

function Field({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  const { collapsed } = useGrowingField(ref, value)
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
})
