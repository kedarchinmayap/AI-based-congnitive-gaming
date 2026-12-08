/** Small shared UI piece for the play areas. */
import type { ReactNode } from 'react'
import { useI18n } from '../../i18n'
import { buttonClassName } from '../ui/buttonStyles'

export function HintButton({ onClick, children }: { onClick: () => void; children?: ReactNode }) {
  const { t } = useI18n()
  return (
    <button type="button" onClick={onClick} className={buttonClassName('secondary', 'small')}>
      {children ?? t('common.showHint')}
    </button>
  )
}
