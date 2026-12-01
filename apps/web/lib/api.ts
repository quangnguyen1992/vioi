// Browser client for the Vioi API (same origin via rewrite). Cookie sessions need the CSRF header on unsafe
// methods; the API rejects them without it. Errors map to short, polite Vietnamese messages.
export const CSRF_HEADER = 'x-vioi-csrf';

export class ApiFailure extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

const MESSAGES: Record<string, string> = {
  invalid_code: 'Mã xác thực không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc yêu cầu mã mới.',
  rate_limited: 'Bạn thao tác quá nhanh. Vui lòng đợi một chút rồi thử lại.',
  unauthenticated: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  invalid_account: 'Tài khoản chọn chưa phù hợp với loại giao dịch này.',
  invalid_reference: 'Không tìm thấy mục liên kết này trong sổ của bạn, hoặc mục đó không dùng được ở đây.',
  invalid_invite: 'Lời mời không còn hiệu lực (đã dùng, đã thu hồi hoặc hết hạn). Vui lòng nhờ người mời gửi lời mời mới.',
  limit_reached: 'Bạn đã đạt giới hạn cho phép (tối đa 20 sổ mỗi người, 20 lời mời đang mở mỗi sổ).',
  invariant_violation: 'Số liệu chưa khớp. Vui lòng kiểm tra lại số tiền trước khi lưu.',
  forbidden: 'Bạn chưa có quyền thực hiện thao tác này trong sổ.',
  archived: 'Nhóm này đã lưu trữ. Mở lại nhóm để thêm khoản chi.',
  idempotency_mismatch: 'Giao dịch này đã được gửi với nội dung khác. Vui lòng tải lại trang và thử lại.',
  invalid_csv: 'Tệp CSV có dòng chưa đúng định dạng.',
  conflict: 'Thao tác này đã được thực hiện trước đó.',
  not_found: 'Không tìm thấy mục này.',
  reauth_required: 'Để bảo vệ tài khoản, bạn cần đăng nhập lại trước khi xóa. Vui lòng đăng nhập lại rồi quay về trang này.',
  transfer_required: 'Bạn đang là chủ duy nhất của một sổ chung còn thành viên khác. Hãy chuyển quyền chủ sổ cho người khác (hoặc mời các thành viên rời sổ) rồi thử lại.',
  email_mismatch: 'Email bạn nhập chưa khớp với email của tài khoản.',
  invalid_request: 'Thông tin nhập chưa hợp lệ.',
};
export function messageFor(code: string, status: number): string {
  if (MESSAGES[code]) return MESSAGES[code]!;
  if (status === 429) return MESSAGES.rate_limited!;
  if (status === 401) return MESSAGES.unauthenticated!;
  if (status >= 500) return 'Vioi đang gặp sự cố. Vui lòng thử lại sau ít phút.';
  return MESSAGES.invalid_request!;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}, f: typeof fetch = fetch): Promise<T> {
  const method = init.method ?? 'GET';
  const headers: Record<string, string> = { accept: 'application/json' };
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET') headers[CSRF_HEADER] = '1';
  const res = await f(path, { method, headers, credentials: 'same-origin', cache: 'no-store', body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  const data = await res.json().catch(() => ({})) as { error?: string };
  if (!res.ok) { const code = data.error ?? 'error'; throw new ApiFailure(res.status, code, messageFor(code, res.status)); }
  return data as T;
}

/** Downloads the caller's data export (JSON attachment) through the browser. The file name comes from the server. */
export async function downloadExport(f: typeof fetch = fetch): Promise<string> {
  const res = await f('/v1/me/export', { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
  if (!res.ok) { const data = await res.json().catch(() => ({})) as { error?: string }; const code = data.error ?? 'error'; throw new ApiFailure(res.status, code, messageFor(code, res.status)); }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'vioi-export.json';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}

export interface Consent { kind: 'terms' | 'privacy' | 'marketing_email' | 'ai_assist'; version: string | null; granted: boolean; at: string | null; source: string | null; recorded: boolean }

export const newKey = () => crypto.randomUUID();

export interface Me { user: { id: string; locale: string; timezone: string; displayName: string | null }; households: { id: string; name: string; kind: string; role: string }[] }
export interface Account { id: string; name: string; type: 'asset' | 'liability' | 'income' | 'expense' | 'equity'; currency: string; visibility: string; private: boolean; system_key?: string | null }
export interface Summary {
  month: string; income: number; expense: number; net: number;
  categories: { accountId: string; name: string; type: string; amount: number }[];
  netWorth: { assets: number; liabilities: number; net: number; accounts: { accountId: string; name: string; type: string; currency: string; native: number; balance: number | null; rate: string | null; rateAsOf: string | null }[] };
  budgets: { id: string; accountId: string; limit: number; spent: number; remaining: number; over: boolean }[];
  goals: { id: string; name: string; target: number; saved: number; dueOn: string | null; percent: number }[];
}
export interface Entry { id: string; occurred_on: string; memo: string | null; visibility: string; reverses_entry_id: string | null; lines: { account_id: string; debit: number; credit: number }[]; fx?: EntryFx | null }
export interface EntryFx { currency: string; amount: number; rate: string; base: number; accountId: string | null; role: 'base' | 'foreign'; partnerId: string | null }
export interface FxInfo { base: string; currencies: { code: string; exp: number }[]; rates: { currency: string; rate: string; asOf: string; source: string }[]; history: { currency: string; rate: string; asOf: string }[] }
export interface Reconcile { account: { id: string; name: string; type: string; currency: string }; asOf: string; book: number; since: string | null; movements: { entryId: string; occurredOn: string; memo: string | null; amount: number }[]; truncated: boolean; history: { id: string; asOf: string; statement: number; book: number; adjusted: boolean; createdAt: string }[] }

export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export interface Member { userId: string; role: Role; displayName: string | null; joinedAt: string; me: boolean }
export interface Invite { id: string; role: Role; createdAt: string; expiresAt: string }
export interface Asset { id: string; private: boolean; name: string; kind: string; status: 'owned' | 'watchlist'; value: number | null; ownership: string; valuedOn: string | null; note: string | null }
export interface Loan { id: string; private: boolean; name: string; lender: string | null; principal: number; rate: string; months: number; method: 'annuity' | 'equal-principal'; startOn: string; balance: number | null; assetId: string | null }
export interface Assets { assets: Asset[]; loans: Loan[]; netWorth: { gross: number; debt: number; net: number; missing: number } | null }
export interface Schedule { rows: { month: number; principal: number; interest: number; payment: number; balance: number }[]; totalInterest: number; totalPayment: number; first: number; max: number }
export interface SplitGroupRow { id: string; name: string; archived: boolean }
export interface SplitGroup {
  group: SplitGroupRow;
  participants: { id: string; displayName: string; me: boolean; linked: boolean; qr: { bin: string; account: string; name: string | null } | null }[];
  expenses: { id: string; payerId: string; amount: number; description: string; occurredOn: string; shares: Record<string, number> }[];
  settlements: { id: string; fromId: string; toId: string; amount: number; settledOn: string; note: string | null }[];
  balances: Record<string, number> | null;
  plan: { from: string; to: string; amount: number; qr: string | null }[];
}
export interface Calendar { month: string; income: number; expense: number; net: number; days: { date: string; income: number; expense: number }[]; truncated: boolean; entries: Entry[] }
export interface Report {
  year: number;
  months: { month: string; income: number; expense: number }[];
  categories: { accountId: string; name: string; type: 'income' | 'expense'; total: number; byMonth: number[] }[];
}
