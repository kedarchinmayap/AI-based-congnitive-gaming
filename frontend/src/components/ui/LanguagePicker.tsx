/** Accessible language select showing every option in its native script. */
import { LOCALES, resolveLocale, useI18n, type LocaleCode } from '../../i18n'

interface LanguagePickerProps {
  /** Free-text value from the API (code, English label or native name). */
  value: string
  onChange: (code: LocaleCode) => void
  id: string
  label?: string
  hint?: string
}

export function LanguagePicker({ value, onChange, id, label, hint }: LanguagePickerProps) {
  const { t } = useI18n()
  const selected = resolveLocale(value)

  return (
    <div>
      {label && (
        <label htmlFor={id} className="block text-base font-semibold text-slate-800">
          {label}
        </label>
      )}
      <select
        id={id}
        value={selected}
        aria-label={label ?? t('register.language')}
        onChange={(event) => onChange(event.target.value as LocaleCode)}
        className="mt-2 min-h-14 w-full rounded-xl border-2 border-sky-100 bg-white px-4 text-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
        dir="auto"
      >
        {LOCALES.map((locale) => (
          <option key={locale.code} value={locale.code}>
            {locale.nativeName}
          </option>
        ))}
      </select>
      {hint && <p className="mt-1.5 text-sm text-slate-500">{hint}</p>}
    </div>
  )
}
