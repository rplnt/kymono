import { useMemo } from 'react'
import { DEFAULT_MODULE_ORDER } from '@/config'
import { useConfig } from '@/contexts'
import { MODULES } from './homeModules'
import type { ModuleConfig } from './homeModules'

/** The home modules in the order the user put them in. */
export function useOrderedModules(): ModuleConfig[] {
  const { getValue } = useConfig()
  return useMemo(() => {
    const order = (mod: ModuleConfig) =>
      getValue<number>(mod.orderPath, DEFAULT_MODULE_ORDER.indexOf(mod.id))
    return [...MODULES].sort((a, b) => order(a) - order(b))
  }, [getValue])
}
