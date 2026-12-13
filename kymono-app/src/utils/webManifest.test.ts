import { addManifest, buildManifest } from './webManifest'

const origin = 'https://kyberia.sk'

describe('web manifest', () => {
  it.each(['/id/9301167', '/id/9301167/', '/id/9301167/123'])(
    'is of the node the app runs in, opened as %s',
    (pathname) => {
      expect(buildManifest({ origin, pathname })).toMatchObject({
        id: 'https://kyberia.sk/id/9301167/',
        start_url: 'https://kyberia.sk/id/9301167/',
        scope: 'https://kyberia.sk/id/9301167',
      })
    }
  )

  it('is of the whole origin outside a node, as in development', () => {
    expect(buildManifest({ origin, pathname: '/' })).toMatchObject({
      start_url: 'https://kyberia.sk/',
      scope: 'https://kyberia.sk/',
    })
  })

  it("replaces the host page's own manifest", () => {
    document.head.innerHTML = '<link rel="manifest" href="/site.json">'
    addManifest()

    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]')
    expect(links).toHaveLength(1)
    const json = decodeURIComponent(links[0].href.slice(links[0].href.indexOf(',') + 1))
    expect(JSON.parse(json)).toMatchObject({ name: 'KyMoNo', display: 'standalone' })
    links[0].remove()
  })
})
