import { EthosCredit } from './EthosCredit';
import { EthosLogo } from './EthosLogo';

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="mx-auto w-full max-w-5xl px-4 py-6">
        <div className="flex w-full flex-col items-center gap-4">
          <EthosLogo href={false} compact />
          <div className="flex w-full flex-col items-center gap-2 text-center text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p className="font-medium text-ink">Community Manager</p>
            <EthosCredit />
            <p>© {year} Ethos</p>
          </div>
          <div className="flex flex-wrap justify-center gap-4 text-xs">
            <a href="/terminos" className="font-medium text-brand hover:underline">
              Términos
            </a>
            <a href="/privacidad" className="font-medium text-brand hover:underline">
              Privacidad
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
