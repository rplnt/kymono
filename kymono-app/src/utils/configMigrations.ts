import type { KymonoConfig } from '@/contexts/configTypes'

/**
 * Brings a stored config up to date with settings that have changed shape.
 * Returns the config itself when there is nothing to do.
 */
export function migrateConfig(config: KymonoConfig): KymonoConfig {
  const global = config.global
  if (!global || typeof global !== 'object' || !('imageViewer' in global)) return config

  // "Tap images to open in a viewer" (on/off) became "Tapping an image opens" (viewer/menu/off)
  const { imageViewer, ...rest } = global as Record<string, unknown>
  return {
    ...config,
    global: { ...rest, imageTap: rest.imageTap ?? (imageViewer === false ? 'off' : 'viewer') },
  }
}
