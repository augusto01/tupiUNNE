import { useEffect, useRef } from "react";

const TURNSTILE_SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export default function Cloudflare({
  siteKey,
  onVerify,
  onExpire,
  onError,
  theme = "auto",
  size = "normal",
  resetKey = 0,
}) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  const callbacksRef = useRef({ onVerify, onExpire, onError });

  callbacksRef.current = { onVerify, onExpire, onError };

  useEffect(() => {
    let cancelled = false;
    const resolvedSiteKey = siteKey || import.meta.env.VITE_TURNSTILE_SITE_KEY;

    const mountWidget = () => {
      if (cancelled || !window.turnstile || !containerRef.current) return;

      if (widgetIdRef.current !== null) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignorar si el widget ya fue desmontado
        }
        widgetIdRef.current = null;
      }

      if (!resolvedSiteKey) {
        console.error("Falta configurar VITE_TURNSTILE_SITE_KEY en el entorno.");
        return;
      }

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: resolvedSiteKey,
        theme,
        size,
        callback: (token) => {
          callbacksRef.current.onVerify?.(token);
        },
        "expired-callback": () => {
          callbacksRef.current.onVerify?.("");
          callbacksRef.current.onExpire?.();
        },
        "error-callback": () => {
          callbacksRef.current.onVerify?.("");
          callbacksRef.current.onError?.();
        },
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      let script = document.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = TURNSTILE_SCRIPT_URL;
        script.async = true;
        script.defer = true;
        document.body.appendChild(script);
      }
      script.addEventListener("load", mountWidget);
    }

    return () => {
      cancelled = true;
      const script = document.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`);
      script?.removeEventListener("load", mountWidget);

      if (window.turnstile && widgetIdRef.current !== null) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignorar al desmontar
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, theme, size, resetKey]);

  return (
    <div className="cloudflare-turnstile-wrapper">
      <div ref={containerRef} />
    </div>
  );
}