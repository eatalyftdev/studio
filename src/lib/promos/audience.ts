export interface Audience {
  roles?: string[];
  countries?: string[];
  services?: string[];
  newUsersOnly?: boolean;
  newUserDays?: number;
}

export interface AudienceCtx {
  role: string | null;
  country: string | null;
  createdMs: number | null;
  service: string | null;
}

/** Audience gate. Country matching is client-asserted (?country=) and noted. */
export function audienceOk(aud: Audience | undefined, ctx: AudienceCtx): boolean {
  if (!aud) return true;
  if (aud.roles && aud.roles.length > 0) {
    if (!ctx.role || !aud.roles.map((r) => r.toLowerCase()).includes(ctx.role.toLowerCase())) return false;
  }
  if (aud.services && aud.services.length > 0) {
    if (!ctx.service) return false;
    const want = aud.services.map((s) => s.toLowerCase());
    if (!want.some((s) => ctx.service!.toLowerCase().includes(s) || s.includes(ctx.service!.toLowerCase()))) return false;
  }
  if (aud.countries && aud.countries.length > 0) {
    if (!ctx.country || !aud.countries.map((c) => c.toUpperCase()).includes(ctx.country.toUpperCase())) return false;
  }
  if (aud.newUsersOnly) {
    if (!ctx.createdMs) return false;
    const days = Number(aud.newUserDays ?? 30);
    if (Date.now() - ctx.createdMs > days * 86_400_000) return false;
  }
  return true;
}
