export function isOIdEnabled(config: { enabled?: boolean } | undefined): boolean {
  return config?.enabled === true;
}
