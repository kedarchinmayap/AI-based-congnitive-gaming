interface AvatarProps {
  initials: string
  size?: 'default' | 'large'
}

export function Avatar({ initials, size = 'default' }: AvatarProps) {
  const dimensions = size === 'large' ? 'size-20 text-2xl' : 'size-11 text-base'

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-teal-600 font-bold text-white ${dimensions}`}
    >
      {initials}
    </span>
  )
}
