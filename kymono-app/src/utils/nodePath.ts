/** Pages about one node: there the side panel shows the node, not replies and people. */
export const isNodePath = (pathname: string) =>
  pathname.startsWith('/id/') ||
  isConfigurePath(pathname) ||
  isStatsPath(pathname) ||
  isNodeKPath(pathname)

export const isConfigurePath = (pathname: string) => pathname.startsWith('/configure/')

export const isStatsPath = (pathname: string) => pathname.startsWith('/stats/')

/** The K of one node; the K page itself is /k. */
export const isNodeKPath = (pathname: string) => pathname.startsWith('/k/')

/** Link state for a node's stats or K opened from the node itself, which is then one step back */
export const FROM_NODE = { fromNode: true }
