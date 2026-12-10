"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkoutSecret, readTrackingAccess, trackingCookie, trackingSeconds } from "../../../server/checkout";

export async function openPrivateTracking(form: FormData) {
  const token = form.get("token");
  const secret = checkoutSecret();
  if (typeof token !== "string" || token.length > 256 || !secret || !readTrackingAccess(token, secret)) {
    redirect("/order/tracking?link=expired");
  }
  (await cookies()).set(trackingCookie, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/order/tracking", maxAge: trackingSeconds,
  });
  redirect("/order/tracking");
}
