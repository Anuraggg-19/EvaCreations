'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/** A failed session check must never redirect or block a public page. */
export function useAccountStatus() {
  const pathname = usePathname();
  const [authenticated, setAuthenticated] = useState(false);
  useEffect(() => {
    let controller: AbortController | undefined;
    const check = async () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch('/api/account/session', {cache: 'no-store', signal: request.signal});
        const data = response.ok ? await response.json() : null;
        if (!request.signal.aborted) setAuthenticated(data?.authenticated === true);
      } catch { if (!request.signal.aborted) setAuthenticated(false); }
    };
    const refresh = () => { if (document.visibilityState === 'visible') void check(); };
    void check();
    window.addEventListener('focus', refresh);
    return () => { controller?.abort(); window.removeEventListener('focus', refresh); };
  }, [pathname]);
  return authenticated;
}
