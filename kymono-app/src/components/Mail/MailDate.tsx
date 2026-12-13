import { useConfigValue } from '@/contexts'
import { formatDate, formatRelativeString } from '@/utils'
import { parseServerDate } from '@/utils/date'
import { CONFIG_PATHS } from '@/config'

/** When a mail was sent, as the reader likes to be told. */
export function MailDate({ timestamp }: { timestamp: string }) {
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  return (
    <span className="mail-date">
      {fullTimestamps ? formatDate(parseServerDate(timestamp)) : formatRelativeString(timestamp)}
    </span>
  )
}
