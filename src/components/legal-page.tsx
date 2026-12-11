import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/radar-mark";
import { useI18n } from "@/lib/i18n";

export const LEGAL_CONTACT_EMAIL = "lucascan7@gmail.com";
export const LEGAL_UPDATED = "2026-12-11";

export type LegalSection = { heading: string; body: ReactNode };

export function LegalPage({ title, updatedLabel, sections }: { title: string; updatedLabel: string; sections: LegalSection[] }) {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5">
        <Link to="/">
          <Wordmark />
        </Link>
        <nav className="flex gap-4 text-sm text-muted-foreground">
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
          <Link to="/support" className="hover:text-foreground">Support</Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-3xl px-5 pb-20 pt-6">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{updatedLabel}</p>
        <div className="mt-8 space-y-8">
          {sections.map((s) => (
            <section key={s.heading}>
              <h2 className="text-lg font-semibold">{s.heading}</h2>
              <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground">{s.body}</div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}

export function useIsSv(): boolean {
  const { locale } = useI18n();
  return locale === "sv";
}

export function Mail() {
  return (
    <a className="underline hover:text-foreground" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
      {LEGAL_CONTACT_EMAIL}
    </a>
  );
}
