import { useEffect, useRef, useState } from "react";

/**
 * Reads the single-use `token` query parameter from an emailed link, then removes it from the address bar
 * so it is not kept in browser history or sent in Referer headers. `ready` is false until the URL is read.
 */
export function useUrlToken(): { token: string; ready: boolean } {
  const [state, setState] = useState({ token: "", ready: false });
  const read = useRef(false);

  useEffect(() => {
    // Effects run twice in development; the second run would no longer find the token.
    if (read.current) return;
    read.current = true;
    const url = new URL(window.location.href);
    const token = url.searchParams.get("token")?.trim() ?? "";
    if (token) {
      url.searchParams.delete("token");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    setState({ token, ready: true });
  }, []);

  return state;
}
