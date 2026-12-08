export type ButtonVariant = 'primary' | 'secondary' | 'ghost'
export type ButtonSize = 'default' | 'large' | 'small'

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-teal-700 text-white shadow-sm hover:bg-teal-800 focus-visible:outline-teal-700',
  secondary:
    'border-2 border-sky-200 bg-white text-sky-900 hover:border-sky-300 hover:bg-sky-50 focus-visible:outline-sky-600',
  ghost: 'text-sky-800 hover:bg-sky-50 focus-visible:outline-sky-600',
}

const sizeClasses: Record<ButtonSize, string> = {
  small: 'min-h-11 px-4 text-base',
  default: 'min-h-12 px-6 text-lg',
  large: 'min-h-14 px-8 text-lg',
}

export function buttonClassName(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'default',
  fullWidth = false,
): string {
  return [
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold',
    'transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
    'disabled:cursor-not-allowed disabled:opacity-60',
    variantClasses[variant],
    sizeClasses[size],
    fullWidth ? 'w-full' : '',
  ]
    .filter(Boolean)
    .join(' ')
}
