import type { ReactNode } from 'react';
import Link from 'next/link';
import { EthosCredit } from '@/components/EthosCredit';
import { EthosLogo } from '@/components/EthosLogo';

type LegalPageLayoutProps = {
  title: string;
  updated: string;
  children: ReactNode;
};

export function LegalSection({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      {title ? (
        <h2 className="text-xl font-semibold tracking-tight text-ink">{title}</h2>
      ) : null}
      <div
        className={`${title ? 'mt-4' : ''} space-y-4 text-base leading-relaxed text-ink [&_a]:font-medium [&_a]:text-brand [&_a]:hover:underline [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6`}
      >
        {children}
      </div>
    </section>
  );
}

export function LegalPageLayout({ title, updated, children }: LegalPageLayoutProps) {
  const year = new Date().getFullYear();

  return (
    <div className="landing-root flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <EthosLogo href="/" compact />
          <Link href="/" className="text-sm font-medium text-brand hover:underline">
            Volver al inicio
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:py-16">
          <header className="text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand">
              Community Manager Automático
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              {title}
            </h1>
            <p className="mt-3 text-sm text-muted">Última actualización: {updated}</p>
          </header>
          <div className="mt-8 flex flex-col gap-5 sm:mt-10 sm:gap-6">{children}</div>
        </article>
      </main>

      <footer className="mt-auto border-t border-line bg-canvas">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-4 px-4 py-8 text-center">
          <EthosLogo href="/" compact />
          <div className="flex flex-wrap justify-center gap-4 text-sm">
            <Link href="/terminos" className="font-medium text-brand hover:underline">
              Términos
            </Link>
            <Link href="/privacidad" className="font-medium text-brand hover:underline">
              Privacidad
            </Link>
            <Link href="/login" className="font-medium text-brand hover:underline">
              Iniciar sesión
            </Link>
          </div>
          <EthosCredit className="text-sm text-muted" />
          <p className="text-xs text-muted">© {year} Ethos Consultoría Digital</p>
        </div>
      </footer>
    </div>
  );
}
