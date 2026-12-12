import { fireEvent, render } from '@testing-library/react'
import { PLACEHOLDER_IMAGE_URL } from '@/utils/parse'
import { NodeImage } from './NodeImage'

const A = '/images/nodes/1/2/1234.gif'
const B = '/images/nodes/5/6/5678.gif'

const image = () => document.querySelector('img') as HTMLImageElement

describe('NodeImage', () => {
  it('shows the placeholder when the picture does not load, and keeps it if that fails too', () => {
    render(<NodeImage src={A} className="avatar" />)
    expect(image()).toHaveAttribute('src', A)

    fireEvent.error(image())
    expect(image()).toHaveAttribute('src', PLACEHOLDER_IMAGE_URL)
    expect(image()).toHaveClass('avatar')

    fireEvent.error(image())
    expect(image()).toHaveAttribute('src', PLACEHOLDER_IMAGE_URL)
  })

  it('shows the placeholder when there is no picture to ask for', () => {
    render(<NodeImage src="" />)
    expect(image()).toHaveAttribute('src', PLACEHOLDER_IMAGE_URL)
  })

  it('tries again when it is given another picture', () => {
    const { rerender } = render(<NodeImage src={A} />)
    fireEvent.error(image())
    rerender(<NodeImage src={B} />)
    expect(image()).toHaveAttribute('src', B)
  })
})
