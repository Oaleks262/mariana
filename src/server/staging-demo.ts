export function stagingDemoEnabled() {
  if (process.env.STORE_STAGING_DEMO !== "1" || !process.env.DATABASE_URL) return false;
  try {
    return new URL(process.env.DATABASE_URL).pathname === "/vovkun_stage";
  } catch {
    return false;
  }
}
