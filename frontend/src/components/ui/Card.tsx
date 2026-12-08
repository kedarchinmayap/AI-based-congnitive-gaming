import type { ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  className?: string
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <section className={`rounded-2xl border border-sky-100 bg-white p-6 shadow-sm ${className}`}>
      {children}
    </section>
  )
}
