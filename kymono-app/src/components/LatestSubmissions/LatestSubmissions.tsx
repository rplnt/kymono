import { CONFIG_PATHS } from '@/config'
import type { ModuleProps } from '@/components/HomeModule'
import { SubmissionsList } from '@/components/FriendsSubmissions/SubmissionsList'

export function LatestSubmissions({ forceRefresh, standalone }: ModuleProps) {
  return (
    <SubmissionsList
      title="latest.submissions"
      slug="latest-submissions"
      emptyMessage="No submissions"
      enabledPath={CONFIG_PATHS.LATEST_SUBMISSIONS_ENABLED}
      countPath={CONFIG_PATHS.LATEST_SUBMISSIONS_COUNT}
      maxPath={CONFIG_PATHS.LATEST_SUBMISSIONS_MAX}
      defaultEnabled={false}
      forceRefresh={forceRefresh}
      standalone={standalone}
    />
  )
}
