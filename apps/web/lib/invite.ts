// Invite links carry the token in the URL fragment, which browsers never send to servers or put in Referer,
// so it stays out of access logs. The token is shown once; Vioi stores only its hash.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const inviteLink = (origin: string, token: string) => `${origin}/app/moi#${token}`;
export function tokenFromHash(hash: string): string | null {
  const t = hash.replace(/^#/, '');
  return TOKEN.test(t) ? t : null;
}
/** "9,5" or "9.5" → "9.5" (what the API accepts: up to 3 integer and 6 decimal digits); anything else → null. */
export function percentInput(v: string): string | null {
  const t = v.trim().replace(',', '.').replace(/%$/, '');
  return /^\d{1,3}(\.\d{1,6})?$/.test(t) && Number(t) <= 100 ? t : null;
}
export const ROLE_LABEL: Record<string, string> = { owner: 'Chủ sổ', admin: 'Quản lý', member: 'Thành viên', viewer: 'Chỉ xem' };
/** Switcher label: "Nhà mình (gia đình)", but "Cá nhân" rather than "Cá nhân (cá nhân)". */
export const switchLabel = (name: string, kind: string) =>
  name.trim().toLocaleLowerCase('vi') === kind.toLocaleLowerCase('vi') ? name : `${name} (${kind})`;
