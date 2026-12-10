"use server";

import { redirect } from "next/navigation";
import { checkoutSecret } from "../../../server/checkout";
import { stagingDemoEnabled } from "../../../server/staging-demo";
import { changeStoreLaunch } from "../../../server/store-launch";
import { requireAdmin } from "../session";

export async function saveLaunchState(form: FormData) {
  const { admin, db } = await requireAdmin(true);
  const operation = form.get("operation");
  const version = form.get("version");
  if (process.env.STORE_CHECKOUT_MODE !== "owner") redirect("/admin/launch?issue=configuration");
  if (operation !== "pause" && operation !== "enable") redirect("/admin/launch?issue=invalid");
  if (operation === "enable") {
    if (stagingDemoEnabled() || process.env.STORE_CHECKOUT_ENABLED !== "1" || !checkoutSecret()) {
      redirect("/admin/launch?issue=configuration");
    }
    if (form.get("approved") !== "on" || typeof version !== "string" || !/^cms:[a-f0-9]{64}$/.test(version)) {
      redirect("/admin/launch?issue=invalid");
    }
  }
  const result = await changeStoreLaunch(db, admin.id, operation, typeof version === "string" ? version : undefined);
  redirect(result === "saved" ? `/admin/launch?saved=${operation}` : `/admin/launch?issue=${result}`);
}
