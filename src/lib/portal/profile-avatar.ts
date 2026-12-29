/** Member portraits come exclusively from photos uploaded through the portal. */
export function getProfileAvatarUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) &&
      /^\/storage\/v1\/object\/public\/leadership-photos\/profiles\/[0-9a-f-]{36}\/[a-z0-9._-]+$/i.test(
        url.pathname,
      )
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
