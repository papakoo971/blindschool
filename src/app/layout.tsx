import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import { AccountMenu, AccountMenuFallback } from "@/components/account-menu";
import "./globals.css";
import { FOOTER_LINKS, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2"
        >
          본문으로 건너뛰기
        </a>
        <header className="border-b">
          <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between gap-4 px-4">
            <Link href="/" className="text-lg font-bold">
              {SITE_NAME}
            </Link>
            <nav aria-label="주 메뉴">
              <ul className="flex flex-wrap items-center justify-end gap-x-1 text-sm sm:text-base">
                <li>
                  <Link
                    href="/schools"
                    className="inline-flex min-h-11 items-center rounded-md px-3 hover:bg-accent"
                  >
                    학교 찾기
                  </Link>
                </li>
                <li>
                  <Link
                    href="/community"
                    className="inline-flex min-h-11 items-center rounded-md px-3 hover:bg-accent"
                  >
                    게시판
                  </Link>
                </li>
                <Suspense fallback={<AccountMenuFallback />}>
                  <AccountMenu />
                </Suspense>
              </ul>
            </nav>
          </div>
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t bg-muted">
          <nav
            aria-label="하단 안내"
            className="mx-auto w-full max-w-[1120px] px-4 py-6"
          >
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {FOOTER_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </footer>
      </body>
    </html>
  );
}
