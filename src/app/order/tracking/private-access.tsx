"use client";

import { useSyncExternalStore } from "react";
import { openPrivateTracking } from "./actions";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

function readToken() {
  const hash = window.location.hash.slice(1);
  return /^[\w-]{1,210}\.[\w-]{43}$/.test(hash) ? hash : "";
}

export function PrivateTrackingAccess() {
  const token = useSyncExternalStore(subscribe, readToken, () => "");
  if (!token) return null;
  return <form action={openPrivateTracking} className="order-line" onSubmit={() => {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }}>
    <input type="hidden" name="token" value={token} />
    <button className="primary" type="submit">Показати замовлення за приватним посиланням</button>
  </form>;
}
