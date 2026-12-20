let current: AbortController | undefined;

export function startOIdFeatureLifetime(): () => void {
  const lifetime = new AbortController();
  current = lifetime;
  return () => {
    lifetime.abort();
    if (current === lifetime) {
      current = undefined;
    }
  };
}

export function AurotroneIdFeatureSignal(): AbortSignal {
  return current?.signal ?? AbortSignal.abort();
}
