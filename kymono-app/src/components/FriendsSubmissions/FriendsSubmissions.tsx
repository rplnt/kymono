import { useFriends } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import type { ModuleProps } from '@/components/HomeModule'
import { SubmissionsList } from './SubmissionsList'

export function FriendsSubmissions({ forceRefresh, standalone }: ModuleProps) {
  const { isFriend } = useFriends()
  return (
    <SubmissionsList
      title="friends.submissions"
      slug="friends-submissions"
      emptyMessage="No submissions from friends"
      enabledPath={CONFIG_PATHS.FRIENDS_SUBMISSIONS_ENABLED}
      countPath={CONFIG_PATHS.FRIENDS_SUBMISSIONS_COUNT}
      maxPath={CONFIG_PATHS.FRIENDS_SUBMISSIONS_MAX}
      filter={(item) => isFriend(item.creatorId)}
      forceRefresh={forceRefresh}
      standalone={standalone}
    />
  )
}
