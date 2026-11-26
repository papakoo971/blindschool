"use client";
import Script from "next/script";
import { useEffect, useId, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}

/**
 * Cloudflare Turnstile. siteKey가 없으면 아무것도 그리지 않는다(개발·테스트).
 * 확인이 끝나면 onToken으로 토큰을 넘긴다. 토큰은 x-captcha-response 헤더로 보낸다.
 */
export function Turnstile({ siteKey, onToken }: { siteKey?: string; onToken: (token: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const scriptId = useId();

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    const tryRender = () => {
      if (cancelled || !ref.current || widgetId.current) return;
      if (!window.turnstile) {
        setTimeout(tryRender, 200);
        return;
      }
      widgetId.current = window.turnstile.render(ref.current, {
        sitekey: siteKey,
        language: "ko",
        callback: (token: string) => onToken(token),
        "expired-callback": () => onToken(null),
        "error-callback": () => onToken(null),
      });
    };
    tryRender();
    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [siteKey, onToken]);

  if (!siteKey) return null;
  return (
    <>
      <Script id={scriptId} src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" />
      <div ref={ref} />
    </>
  );
}

export function captchaHeaders(token: string | null): Record<string, string> | undefined {
  return token ? { "x-captcha-response": token } : undefined;
}
