import { migrateConfig } from './configMigrations'

describe('migrateConfig', () => {
  it('turns a switched-off image viewer into image tap "off"', () => {
    expect(migrateConfig({ global: { imageViewer: false, fontSize: 'L' } })).toEqual({
      global: { imageTap: 'off', fontSize: 'L' },
    })
  })

  it('turns a switched-on image viewer into image tap "viewer"', () => {
    expect(migrateConfig({ global: { imageViewer: true } })).toEqual({
      global: { imageTap: 'viewer' },
    })
  })

  it('keeps an image tap choice that is already stored', () => {
    expect(migrateConfig({ global: { imageViewer: false, imageTap: 'menu' } })).toEqual({
      global: { imageTap: 'menu' },
    })
  })

  it('returns a config without the old setting as it is', () => {
    const config = { version: 'v2.1.0', global: { fontSize: 'S' } }

    expect(migrateConfig(config)).toBe(config)
  })

  it('does not change the config it was given', () => {
    const config = { global: { imageViewer: false } }

    migrateConfig(config)

    expect(config).toEqual({ global: { imageViewer: false } })
  })

  it('copes with a config that has no usable global section', () => {
    expect(migrateConfig({})).toEqual({})
    expect(migrateConfig({ global: 'broken' })).toEqual({ global: 'broken' })
  })
})
