import { clampView, doubleTapScale, fitSize, maxScale, zoomAbout } from './imageZoom'

const phone = { width: 400, height: 800 }

describe('fitSize', () => {
  it('shrinks a large image to fit the screen, keeping its shape', () => {
    expect(fitSize({ width: 2000, height: 1000 }, phone)).toEqual({ width: 400, height: 200 })
    expect(fitSize({ width: 1000, height: 4000 }, phone)).toEqual({ width: 200, height: 800 })
  })

  it('enlarges a small image, but to no more than twice its size', () => {
    expect(fitSize({ width: 300, height: 150 }, phone)).toEqual({ width: 400, height: 200 })
    expect(fitSize({ width: 50, height: 40 }, phone)).toEqual({ width: 100, height: 80 })
  })
})

describe('zoom limits', () => {
  it('lets a large image be zoomed to twice its real size', () => {
    const natural = { width: 4000, height: 2000 }
    expect(maxScale(natural, fitSize(natural, phone))).toBe(20)
  })

  it('lets any image be zoomed at least four times', () => {
    const natural = { width: 300, height: 150 }
    expect(maxScale(natural, fitSize(natural, phone))).toBe(4)
  })

  it('double tap zooms to the real size of a large image, otherwise two times', () => {
    const large = { width: 2000, height: 1000 }
    expect(doubleTapScale(large, fitSize(large, phone))).toBe(5)
    const small = { width: 300, height: 150 }
    expect(doubleTapScale(small, fitSize(small, phone))).toBe(2)
  })
})

describe('zoomAbout', () => {
  it('keeps the part of the image under the fingers in place', () => {
    // Fingers 100px right of and 50px above the centre of the screen
    const point = { x: 100, y: -50 }
    const view = zoomAbout({ scale: 1, x: 0, y: 0 }, 3, point)

    expect(view.scale).toBe(3)
    // The image point that was under the fingers: (100, -50) from the image centre.
    // Scaled by 3 and moved by the offset, it is still under the fingers.
    expect(100 * view.scale + view.x).toBe(point.x)
    expect(-50 * view.scale + view.y).toBe(point.y)
  })

  it('zooms about the centre without moving the image', () => {
    expect(zoomAbout({ scale: 2, x: 0, y: 0 }, 4, { x: 0, y: 0 })).toEqual({ scale: 4, x: 0, y: 0 })
  })
})

describe('clampView', () => {
  const fitted = { width: 400, height: 200 }

  it('keeps the scale between fitting the screen and the maximum', () => {
    expect(clampView({ scale: 0.4, x: 0, y: 0 }, fitted, phone, 4).scale).toBe(1)
    expect(clampView({ scale: 9, x: 0, y: 0 }, fitted, phone, 4).scale).toBe(4)
  })

  it('does not let an edge of the image be dragged into the screen', () => {
    // At 3x the image is 1200 wide on a 400 wide screen: 400 of travel each way
    expect(clampView({ scale: 3, x: 900, y: 0 }, fitted, phone, 4).x).toBe(400)
    expect(clampView({ scale: 3, x: -900, y: 0 }, fitted, phone, 4).x).toBe(-400)
    expect(clampView({ scale: 3, x: 150, y: 0 }, fitted, phone, 4).x).toBe(150)
  })

  it('keeps the image centred along a side that still fits the screen', () => {
    // At 3x the image is 600 tall, less than the 800 tall screen
    expect(clampView({ scale: 3, x: 0, y: 70 }, fitted, phone, 4).y).toBe(0)
  })
})
