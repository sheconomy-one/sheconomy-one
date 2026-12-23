import { lazy, Suspense, type ReactNode, useState } from 'react'

import { Button, Icons } from '~/components/ui/chrome'
import type { Meeting } from '~/co-work/lib/types'
import type { SharePayload } from '~/lib/share'

const MeetingShareSheet = lazy(() =>
  import('~/co-work/components/MeetingShareSheet').then((module) => ({
    default: module.MeetingShareSheet,
  })),
)
const ShareSheet = lazy(() =>
  import('~/components/share/ShareSheet').then((module) => ({
    default: module.ShareSheet,
  })),
)

type ShareButtonProps = {
  payload?: SharePayload
  /** When set, opens the Co-Work meeting share sheet (calendar + social). */
  meeting?: Meeting
  label?: string
  variant?: 'icon' | 'outline' | 'ghost'
  size?: '$2' | '$3' | '$4'
  sheetTitle?: string
  copyLabel?: string
  copyToastMessage?: string
  extraActions?: ReactNode
  onOpen?: () => void
  autoAddToCalendar?: boolean
}

export function ShareButton({
  payload,
  meeting,
  label = 'Share',
  variant = 'outline',
  size = '$3',
  sheetTitle,
  copyLabel,
  copyToastMessage,
  extraActions,
  onOpen,
  autoAddToCalendar,
}: ShareButtonProps) {
  const [open, setOpen] = useState(false)

  function handleOpen() {
    onOpen?.()
    setOpen(true)
  }

  const sheet = open ? (
    meeting ? (
      <Suspense fallback={null}>
        <MeetingShareSheet
          open={open}
          onOpenChange={setOpen}
          meeting={meeting}
          autoAddToCalendar={autoAddToCalendar}
        />
      </Suspense>
    ) : payload ? (
      <Suspense fallback={null}>
        <ShareSheet
          open={open}
          onOpenChange={setOpen}
          payload={payload}
          title={sheetTitle ?? label}
          copyLabel={copyLabel}
          copyToastMessage={copyToastMessage}
          extraActions={extraActions}
        />
      </Suspense>
    ) : null
  ) : null

  if (variant === 'icon') {
    return (
      <>
        <Button
          tone="ghost"
          size={size}
          borderRadius={999}
          icon={<Icons.Share2 size={18} />}
          aria-label={label}
          onPress={handleOpen}
        />
        {sheet}
      </>
    )
  }

  return (
    <>
      <Button
        tone={variant === 'ghost' ? 'ghost' : 'outline'}
        size={size}
        borderRadius={999}
        icon={<Icons.Share2 size={15} />}
        onPress={handleOpen}
      >
        {label}
      </Button>
      {sheet}
    </>
  )
}
