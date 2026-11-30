// Browser client for the Vioi API (same origin via rewrite). Cookie sessions need the CSRF header on unsafe
// methods; the API rejects them without it. Errors map to short, polite Vietnamese messages.
export const CSRF_HEADER = 'x-vioi-csrf';

export class ApiFailure extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

const MESSAGES: Record<string, string> = {
  invalid_code: 'Mã chưa đúng hoặc đã hết hạn. Bạn thử lại nhé.',
  rate_limited: 'Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại nhé.',
  unauthenticated: 'Phiên đăng nhập đã hết. Bạn đăng nhập lại nhé.',
  invalid_account: 'Tài khoản chọn chưa phù hợp với loại giao dịch này.',
  invalid_reference: 'Không tìm thấy tài khoản này trong sổ của bạn.',
  idempotency_mismatch: 'Giao dịch này đã được gửi với nội dung khác. Bạn tải lại trang rồi thử lại nhé.',
  invalid_csv: 'Tệp CSV có dòng chưa đúng định dạng.',
  conflict: 'Thao tác này đã được thực hiện trước đó.',
  not_found: 'Không tìm thấy mục này.',
  invalid_request: 'Thông tin nhập chưa hợp lệ.',
};
export function messageFor(code: string, status: number): string {
  if (MESSAGES[code]) return MESSAGES[code]!;
  if (status === 429) return MESSAGES.rate_limited!;
  if (status === 401) return MESSAGES.unauthenticated!;
  if (status >= 500) return 'Vioi đang gặp sự cố. Bạn thử lại sau ít phút nhé.';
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

export const newKey = () => crypto.randomUUID();

export interface Me { user: { id: string; locale: string; timezone: string }; households: { id: string; name: string; kind: string; role: string }[] }
export interface Account { id: string; name: string; type: 'asset' | 'liability' | 'income' | 'expense' | 'equity'; currency: string; visibility: string; private: boolean }
export interface Summary {
  month: string; income: number; expense: number; net: number;
  categories: { accountId: string; name: string; type: string; amount: number }[];
  netWorth: { assets: number; liabilities: number; net: number; accounts: { accountId: string; name: string; type: string; balance: number }[] };
  budgets: { id: string; accountId: string; limit: number; spent: number; remaining: number; over: boolean }[];
  goals: { id: string; name: string; target: number; saved: number; dueOn: string | null; percent: number }[];
}
export interface Entry { id: string; occurred_on: string; memo: string | null; visibility: string; reverses_entry_id: string | null; lines: { account_id: string; debit: number; credit: number }[] }
