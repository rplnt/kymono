import { useState } from 'react'
import type { SettingTemplate, SettingOption, ConfigJson } from '@/types'
import { useConfig } from '@/contexts'
import { CONFIG_PATHS, CONFIG_DEFAULTS, DEFAULT_MODULE_ORDER } from '@/config'
import { useTitle } from '@/utils/useTitle'

function d(path: string): SettingOption['value'] {
  return CONFIG_DEFAULTS[path] as SettingOption['value']
}

const SUBMISSIONS_COUNTS = [3, 5, 10, 15, 20]
// The server gives the site's latest 128, which the friends' ones are picked from
const SUBMISSIONS_MAXIMUMS = [5, 10, 15, 20, 30, 50, 100]

const settingsConfig: ConfigJson = {
  version: 1,
  template: [
    {
      title: 'Global',
      name: 'global',
      settings: [
        {
          name: 'fontSize',
          description: 'Size',
          type: 'enum',
          value: ['S', 'M', 'L', 'XL'],
        },
        {
          name: 'pageWidth',
          description: 'Page width on large screens',
          type: 'enum',
          value: ['wide', 'narrow'],
        },
        {
          name: 'defaultScreen',
          description: 'Screen to show when KyMoNo is started',
          type: 'enum',
          value: ['H', 'B', 'K', 'M'],
        },
        {
          name: 'fullTimestamps',
          description: 'Display full timestamps',
          type: 'boolean',
          value: d(CONFIG_PATHS.FULL_TIMESTAMPS),
        },
        {
          name: 'commentToolbar',
          description: 'Show prev/next navigation between sibling nodes',
          type: 'boolean',
          value: d(CONFIG_PATHS.COMMENT_TOOLBAR),
        },
        {
          name: 'responsiveYoutube',
          description: 'Resize YouTube embeds to fit screen width',
          type: 'boolean',
          value: d(CONFIG_PATHS.RESPONSIVE_YOUTUBE),
        },
        {
          name: 'responsiveImages',
          description: 'Resize images to fit screen width',
          type: 'boolean',
          value: d(CONFIG_PATHS.RESPONSIVE_IMAGES),
        },
        {
          name: 'imageTap',
          description: 'Tapping an image opens',
          type: 'enum',
          value: ['viewer', 'menu', 'off'],
        },
        {
          name: 'pullToRefresh',
          description: 'Pull to refresh on touch devices',
          type: 'boolean',
          value: d(CONFIG_PATHS.PULL_TO_REFRESH),
        },
      ],
    },
    {
      title: 'Home',
      name: 'home',
      settings: [
        {
          name: 'twoColumnLayout',
          description: 'Two-column layout on desktop',
          type: 'boolean',
          value: d(CONFIG_PATHS.TWO_COLUMN_LAYOUT),
        },
        {
          name: 'modules',
          description: 'Modules',
          type: 'modules',
          value: '',
        },
      ],
    },
    {
      title: 'Bookmarks',
      name: 'bookmarks',
      settings: [
        {
          name: 'includeDescendants',
          description: 'NEW filter will also show nodes with new descendants',
          type: 'boolean',
          value: d(CONFIG_PATHS.INCLUDE_DESCENDANTS),
        },
      ],
    },
    {
      title: 'K',
      name: 'k',
      settings: [
        {
          name: 'progressiveDisplay',
          description: 'Progressive load (display items in batches)',
          type: 'boolean',
          value: d(CONFIG_PATHS.K_PROGRESSIVE_DISPLAY),
        },
        {
          name: 'autoLoadOnScroll',
          description: 'Auto-load next item on scroll to bottom',
          type: 'boolean',
          value: d(CONFIG_PATHS.K_AUTO_LOAD_SCROLL),
        },
      ],
    },
    {
      title: 'Node',
      name: 'node',
      settings: [
        {
          name: 'progressiveComments',
          description: 'Progressive load (display comment groups in batches)',
          type: 'boolean',
          value: d(CONFIG_PATHS.NODE_PROGRESSIVE_COMMENTS),
        },
        {
          name: 'autoLoadCommentsOnScroll',
          description: 'Auto-load next group on scroll to bottom',
          type: 'boolean',
          value: d(CONFIG_PATHS.NODE_AUTO_LOAD_COMMENTS_SCROLL),
        },
        {
          name: 'hideTopic',
          description: 'Hide topic by default (forums & nodeshells)',
          type: 'boolean',
          value: d(CONFIG_PATHS.NODE_HIDE_TOPIC),
        },
        {
          name: 'hideMood',
          description: 'Hide mood text in user signatures',
          type: 'boolean',
          value: d(CONFIG_PATHS.NODE_HIDE_MOOD),
        },
      ],
    },
  ],
}

interface ModuleSettings {
  id: string
  label: string
  enabledPath: string
  orderPath: string
  /** Only for modules that let the user choose how much they show */
  countPath?: string
  maxPath?: string
}

const MODULE_CONFIG: ModuleSettings[] = [
  {
    id: 'quickBookmarks',
    label: 'Quick Bookmarks',
    enabledPath: CONFIG_PATHS.QUICK_BOOKMARKS_ENABLED,
    orderPath: CONFIG_PATHS.QUICK_BOOKMARKS_ORDER,
  },
  {
    id: 'mpn',
    label: 'Most Populated Nodes',
    enabledPath: CONFIG_PATHS.MPN_ENABLED,
    orderPath: CONFIG_PATHS.MPN_ORDER,
  },
  {
    id: 'friendsSubmissions',
    label: "Friends' Submissions",
    enabledPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_ENABLED,
    orderPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_ORDER,
    countPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_COUNT,
    maxPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_MAX,
  },
  {
    id: 'latestSubmissions',
    label: 'Latest Submissions',
    enabledPath: CONFIG_PATHS.LATEST_SUBMISSIONS_ENABLED,
    orderPath: CONFIG_PATHS.LATEST_SUBMISSIONS_ORDER,
    countPath: CONFIG_PATHS.LATEST_SUBMISSIONS_COUNT,
    maxPath: CONFIG_PATHS.LATEST_SUBMISSIONS_MAX,
  },
  {
    id: 'hotNodes',
    label: 'Hot Nodes',
    enabledPath: CONFIG_PATHS.HOT_NODES_ENABLED,
    orderPath: CONFIG_PATHS.HOT_NODES_ORDER,
  },
  {
    id: 'freshK',
    label: 'Fresh K',
    enabledPath: CONFIG_PATHS.FRESH_K_ENABLED,
    orderPath: CONFIG_PATHS.FRESH_K_ORDER,
  },
]

type SettingValue = SettingOption['value']

interface ChoiceSelectProps {
  path: string
  choices: (string | number)[]
}

function ChoiceSelect({ path, choices }: ChoiceSelectProps) {
  const { getValue, setValue } = useConfig()
  const value = getValue(path, (CONFIG_DEFAULTS[path] ?? choices[0]) as string | number)
  return (
    <select
      value={String(value)}
      // By index, so that a number is stored as a number
      onChange={(e) => setValue(path, choices[e.target.selectedIndex])}
      className="setting-select"
    >
      {choices.map((choice) => (
        <option key={choice} value={choice}>
          {choice}
        </option>
      ))}
    </select>
  )
}

function ModuleControl() {
  const { getValue, setValue: setConfigValue } = useConfig()

  const sorted = [...MODULE_CONFIG].sort((a, b) => {
    const defA = DEFAULT_MODULE_ORDER.indexOf(a.id)
    const defB = DEFAULT_MODULE_ORDER.indexOf(b.id)
    const orderA = getValue<number>(a.orderPath, defA === -1 ? 999 : defA)
    const orderB = getValue<number>(b.orderPath, defB === -1 ? 999 : defB)
    return orderA - orderB
  })

  const moveUp = (index: number) => {
    if (index === 0) return
    const cur = sorted[index]
    const prev = sorted[index - 1]
    setConfigValue(cur.orderPath, index - 1)
    setConfigValue(prev.orderPath, index)
  }

  const moveDown = (index: number) => {
    if (index === sorted.length - 1) return
    const cur = sorted[index]
    const next = sorted[index + 1]
    setConfigValue(cur.orderPath, index + 1)
    setConfigValue(next.orderPath, index)
  }

  return (
    <div className="setting-order-list">
      {sorted.map((mod, index) => {
        const enabledDefault = (CONFIG_DEFAULTS[mod.enabledPath] as boolean) ?? true
        const enabled = getValue<boolean>(mod.enabledPath, enabledDefault)
        return (
          <div key={mod.id} className="setting-order-item">
            <label className="setting-order-toggle">
              <input
                type="checkbox"
                className="setting-checkbox"
                checked={Boolean(enabled)}
                onChange={(e) => setConfigValue(mod.enabledPath, e.target.checked)}
              />
              <span className="setting-order-label">{mod.label}</span>
            </label>
            <div className="setting-order-arrows">
              <button
                className="btn-outline btn-small setting-order-btn"
                onClick={() => moveUp(index)}
                disabled={index === 0}
                title="Move up"
              >
                ▲
              </button>
              <button
                className="btn-outline btn-small setting-order-btn"
                onClick={() => moveDown(index)}
                disabled={index === sorted.length - 1}
                title="Move down"
              >
                ▼
              </button>
            </div>
            {enabled && mod.countPath && mod.maxPath && (
              <div className="setting-order-options">
                <label>
                  show <ChoiceSelect path={mod.countPath} choices={SUBMISSIONS_COUNTS} />
                </label>
                <label>
                  up to <ChoiceSelect path={mod.maxPath} choices={SUBMISSIONS_MAXIMUMS} />
                </label>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

interface SettingControlProps {
  category: string
  option: SettingOption
}

function SettingControl({ category, option }: SettingControlProps) {
  const { getValue, setValue: setConfigValue } = useConfig()
  const path = `${category}.${option.name}`
  const defaultValue =
    CONFIG_DEFAULTS[path] ?? (option.type === 'enum' ? (option.value as string[])[0] : option.value)
  const value = getValue(path, defaultValue as SettingValue)

  const handleChange = (newValue: SettingValue) => {
    setConfigValue(path, newValue)
  }

  switch (option.type) {
    case 'boolean':
      return (
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => handleChange(e.target.checked)}
          className="setting-checkbox"
        />
      )

    case 'enum':
      return <ChoiceSelect path={path} choices={option.value as string[]} />

    case 'modules':
      return <ModuleControl />

    default:
      return <span>Unknown type: {option.type}</span>
  }
}

interface SettingSectionProps {
  section: SettingTemplate
}

function SettingSection({ section }: SettingSectionProps) {
  return (
    <div className="setting-section">
      <div className="cat-header cat">{section.title}</div>
      {section.settings.map((option) => {
        const inner = (
          <>
            <div className="setting-description">{option.description}</div>
            <SettingControl category={section.name} option={option} />
          </>
        )
        if (option.type === 'modules') {
          return (
            <div key={option.name}>
              <SettingControl category={section.name} option={option} />
            </div>
          )
        }
        return option.type === 'boolean' ? (
          <label key={option.name} className="setting-row setting-row-toggle">
            {inner}
          </label>
        ) : (
          <div key={option.name} className="setting-row">
            {inner}
          </div>
        )
      })}
    </div>
  )
}

function ResetConfigButton() {
  const { resetConfig } = useConfig()
  const [confirming, setConfirming] = useState(false)

  return (
    <button
      className={`btn-outline${confirming ? ' btn-danger' : ''}`}
      onClick={() => {
        if (confirming) {
          resetConfig()
          setConfirming(false)
        } else {
          setConfirming(true)
        }
      }}
      onBlur={() => setConfirming(false)}
    >
      {confirming ? 'confirm reset' : 'reset config'}
    </button>
  )
}

export function Settings() {
  useTitle('Settings')
  return (
    <div>
      {settingsConfig.template.map((section) => (
        <SettingSection key={section.name} section={section} />
      ))}
      <div className="setting-section">
        <ResetConfigButton />
      </div>
    </div>
  )
}
