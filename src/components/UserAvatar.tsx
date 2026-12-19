import type { User } from 'firebase/auth'
import { useState } from 'react'

interface Props {
  user: User | null
  size?: 'sm' | 'lg'
  className?: string
}

const SIZE_CLASSES = {
  sm: 'h-5 w-5 text-[10px]',
  lg: 'h-12 w-12 text-lg',
}

/**
 * Displays the user's Google/provider profile photo with `no-referrer`
 * (required for lh3.googleusercontent.com) and falls back cleanly to a serif initial.
 */
export default function UserAvatar({ user, size = 'sm', className = '' }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const photoUrl =
    user?.photoURL || user?.providerData.find((provider) => Boolean(provider?.photoURL))?.photoURL || null
  const initial = (user?.displayName || user?.email || 'M').slice(0, 1).toUpperCase()
  const showPhoto = Boolean(photoUrl && failedUrl !== photoUrl)

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent font-editorial font-medium text-bg ring-1 ring-line ${SIZE_CLASSES[size]} ${className}`}
    >
      {showPhoto ? (
        <img
          src={photoUrl!}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(photoUrl)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </span>
  )
}
