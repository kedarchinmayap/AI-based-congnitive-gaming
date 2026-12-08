import { HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { useI18n } from '../../i18n'
import { Logo } from './Logo'

interface AuthLayoutProps {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { t } = useI18n()
  const highlights = [
    {
      key: 'gentle',
      icon: Sparkles,
      title: t('auth.highlight.gentle.title'),
      text: t('auth.highlight.gentle.text'),
    },
    {
      key: 'caregivers',
      icon: HeartHandshake,
      title: t('auth.highlight.caregivers.title'),
      text: t('auth.highlight.caregivers.text'),
    },
    {
      key: 'private',
      icon: ShieldCheck,
      title: t('auth.highlight.private.title'),
      text: t('auth.highlight.private.text'),
    },
  ]

  return (
    <div className="min-h-screen bg-sky-50/50 lg:grid lg:grid-cols-2">
      <aside className="hidden flex-col bg-gradient-to-br from-sky-100 via-white to-emerald-100 p-12 lg:flex">
        <Logo />

        <div className="my-auto max-w-lg py-10">
          <h2 className="text-4xl font-bold leading-tight tracking-tight text-slate-900">
            {t('auth.hero.title')}
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-slate-600">{t('auth.hero.text')}</p>

          <ul className="mt-10 space-y-6">
            {highlights.map(({ key, icon: Icon, title: itemTitle, text }) => (
              <li key={key} className="flex gap-4">
                <span className="shrink-0 rounded-xl bg-white p-3 text-teal-700 shadow-sm">
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-semibold text-slate-900">{itemTitle}</p>
                  <p className="text-base leading-relaxed text-slate-600">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-sm text-slate-500">{t('auth.footer.note')}</p>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-xl">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
          <p className="mt-2 text-lg text-slate-600">{subtitle}</p>

          <div className="mt-8 rounded-2xl border border-sky-100 bg-white p-6 shadow-sm sm:p-8">
            {children}
          </div>

          {footer && <div className="mt-7 text-center text-lg">{footer}</div>}
        </div>
      </main>
    </div>
  )
}
