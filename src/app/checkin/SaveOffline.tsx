"use client";

import { useEffect, useState } from "react";
import { loadSnapshot as loadLocal, pending, saveSnapshot } from "@/lib/offlineStore";
import type { Snapshot } from "@/lib/checkin";

/** Downloads each movement's page and data so check-in works later without a connection. */
export function SaveOffline({ ids }: { ids: string[] }) {
  const [state, setState] = useState<string>("");
  const key = ids.join(",");

  useEffect(() => {
    if (!navigator.onLine || ids.length === 0) return;
    let cancelled = false;
    (async () => {
      setState("Saving for offline use…");
      let saved = 0;
      // Make sure the service worker controls the page before warming its cache.
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready.catch(() => null);
        if (!navigator.serviceWorker.controller) {
          await new Promise((res) => {
            navigator.serviceWorker.addEventListener("controllerchange", res, { once: true });
            setTimeout(res, 3000);
          });
        }
      }
      for (const id of ids) {
        try {
          await fetch(`/checkin/${id}`, { headers: { "x-convoy-prefetch": "1" }, credentials: "same-origin" });
          // Don't overwrite a local copy that still has unsynced changes.
          const local = await loadLocal(id);
          if (!local || (await pending(id)).length === 0) {
            const r = await fetch(`/api/checkin/${id}`, { cache: "no-store" });
            if (r.ok) await saveSnapshot((await r.json()) as Snapshot);
          }
          saved++;
        } catch {}
      }
      if (!cancelled) setState(`${saved} of ${ids.length} saved on this device.`);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state ? <p className="text-xs text-slate-500">{state}</p> : null;
}
