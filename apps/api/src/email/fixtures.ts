// Synthetic variables for every template (tests and the dev preview). Invented names, example.test addresses,
// no real people, amounts or documents.
import type { TemplateId } from './templates.ts';

export const SYNTHETIC: Record<TemplateId, Record<string, string>> = {
  otp: { code: '482916', minutes: '10' },
  'admin-otp': { code: '730145', minutes: '10' },
  welcome: { name: 'Minh Anh' },
  'new-login': { device: 'Safari trên iPhone', when: '2026-11-30T02:15:00Z', place: 'Hà Nội' },
  'revoked-session': { device: 'Chrome trên Windows', when: '2026-11-30T09:40:00Z', by: 'user' },
  recovery: { code: '159357', minutes: '10' },
  'group-invite': { inviter: 'Lan Phương', group: 'Chuyến Đà Lạt', inviteUrl: `https://vioi.app/app/moi#${'A'.repeat(43)}` },
  'budget-warning': { name: 'Minh Anh', category: 'Ăn uống', percent: '85', period: 'tháng 11/2026', spent: '4250000', limit: '5000000', showAmounts: '1' },
  'recurring-bill': { name: 'Minh Anh', bill: 'Tiền internet', due: '2026-12-05', amount: '240000', showAmounts: '1' },
  'goal-met': { name: 'Minh Anh', goal: 'Quỹ du lịch', target: '30000000', showAmounts: '1' },
  'repayment-reminder': { name: 'Minh Anh', group: 'Nhà trọ', to: 'Quang Huy', amount: '350000', showAmounts: '1' },
  settlement: { name: 'Minh Anh', group: 'Nhà trọ', counterparty: 'Quang Huy', settledOn: '2026-11-29', amount: '350000', showAmounts: '1' },
  'weekly-digest': { name: 'Minh Anh', week: '24–30/11/2026', count: '23', spendChange: '-12', top: 'Ăn uống', spent: '2180000', income: '9000000', showAmounts: '1' },
  'ticket-received': { name: 'Minh Anh', ref: 'VH-20481', topic: 'Câu hỏi về nhóm chia tiền' },
  'support-reply': { name: 'Minh Anh', ref: 'VH-20481', agent: 'Thu Hà', message: 'Chào bạn,\nCảm ơn bạn đã chờ. Bạn có thể vào Chia tiền, chọn nhóm rồi bấm “Ghi nhận đã trả”.\nChúc bạn một ngày vui!', ticketUrl: 'https://vioi.app/support' },
  'apply-received': { name: 'Minh Anh', ref: 'UV-7K2Q9D', job: 'Software Developer' },
  'apply-new': { name: 'Minh Anh', ref: 'UV-7K2Q9D', job: 'Software Developer' },
  'apply-followup': { name: 'Minh Anh', ref: 'UV-7K2Q9D', job: 'Software Developer' },
  'apply-update': { name: 'Minh Anh', ref: 'UV-7K2Q9D', job: 'Software Developer', status: 'interview' },
};

/** Fake secret and address for rendering a marketing preview: never a real credential. */
export const PREVIEW_UNSUBSCRIBE_SECRET = 'preview-only-secret-0123456789abcdef0123';
export const PREVIEW_RECIPIENT = 'minh.anh@example.test';
