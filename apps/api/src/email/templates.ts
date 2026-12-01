// Template registry. Vietnamese first (customer-facing copy: natural, polite). Rules enforced by the type and by tests:
//   * subject and preheader are constants: they can never contain a variable, so no amount, name, code or document
//     text reaches a lock screen or an inbox list;
//   * amounts appear in the body only when the user opted in (showAmounts = '1'); the default is percentages and words;
//   * security templates are locked: no marketing footer, no unsubscribe, never queued by marketing paths;
//   * marketing templates (weekly-digest) are only sent with consent and always carry an unsubscribe link.
import { ORIGIN } from './brand.ts';
import type { Block } from './layout.ts';
import type { Spec, Vars } from './vars.ts';
import { moneyVi, dateVi, dateTimeVi } from './format.ts';

export const TEMPLATE_IDS = ['otp', 'admin-otp', 'welcome', 'new-login', 'revoked-session', 'recovery', 'group-invite', 'budget-warning',
  'recurring-bill', 'goal-met', 'repayment-reminder', 'settlement', 'weekly-digest', 'ticket-received', 'support-reply',
  'apply-received', 'apply-new', 'apply-followup', 'apply-update'] as const;
export type TemplateId = typeof TEMPLATE_IDS[number];
export type Category = 'security' | 'transactional' | 'marketing';

export interface TemplateDef {
  category: Category;
  subject: string;          // constant
  preheader: string;        // constant
  heading: string;          // constant
  reason: string;           // why the recipient gets this mail (footer)
  spec: Spec;
  blocks(v: Vars): Block[];
}

const NAME = { kind: 'text', max: 60 } as const;
const SHOW = { kind: 'flag' } as const;
const REASON_ACCOUNT = 'Bạn nhận được thư này vì có tài khoản Vioi.';
const REASON_SECURITY = 'Đây là thư bảo mật tự động từ Vioi. Vioi không bao giờ hỏi mã hay mật khẩu của bạn qua điện thoại hoặc tin nhắn.';
const REASON_MARKETING = 'Bạn nhận được thư này vì đã đồng ý nhận thư tổng kết từ Vioi.';
const greet = (v: Vars) => `Chào ${v.name ?? 'bạn'},`;
const amounts = (v: Vars) => v.showAmounts === '1';
const app = (p: string) => `${ORIGIN}${p}`;
const FACEBOOK = 'https://www.facebook.com/vioiapp';
const REASON_APPLY = 'Bạn nhận được thư này vì đã ứng tuyển vào Vioi qua vioi.app. Hồ sơ được lưu tối đa 12 tháng; bạn có thể trả lời thư này để rút hồ sơ.';
const JOB = { kind: 'text', max: 120, required: true } as const;
const STATUS_COPY: Record<string, string> = {
  screening: 'Hồ sơ của bạn đang được đội tuyển dụng xem xét kỹ hơn. Chúng tôi sẽ liên hệ ngay khi có bước tiếp theo.',
  interview: 'Chúc mừng bạn! Hồ sơ của bạn đã qua vòng sàng lọc. Đội tuyển dụng sẽ gửi lịch phỏng vấn trong thư riêng; bạn để ý hộp thư giúp chúng tôi nhé.',
  offer: 'Chúc mừng bạn! Vioi muốn mời bạn gia nhập đội ngũ. Thư mời chi tiết sẽ được gửi riêng để bạn xem xét.',
  hired: 'Chào mừng bạn đến với đội ngũ Vioi! Chúng tôi sẽ sớm liên hệ để chuẩn bị cho ngày đầu tiên của bạn.',
  rejected: 'Cảm ơn bạn đã dành thời gian ứng tuyển. Sau khi cân nhắc, lần này chúng tôi chưa thể tiếp tục cùng bạn ở vị trí này. Hồ sơ của bạn vẫn được lưu để chúng tôi liên hệ khi có cơ hội phù hợp hơn, trong thời hạn 12 tháng.',
  withdrawn: 'Chúng tôi đã ghi nhận việc bạn rút hồ sơ. Cảm ơn bạn đã quan tâm đến Vioi, mong có dịp đồng hành cùng bạn sau này.',
};
const minutesOf = (v: Vars) => v.minutes ?? '10';

const codeSpec: Spec = { code: { kind: 'code', required: true }, minutes: { kind: 'int', min: 1, max: 60 } };
const codeBlocks = (lead: string, ignore: string) => (v: Vars): Block[] => [
  { t: 'p', text: 'Chào bạn,' }, { t: 'p', text: lead }, { t: 'code', value: v.code! },
  { t: 'p', text: `Mã có hiệu lực trong ${minutesOf(v)} phút và chỉ dùng được một lần.` },
  { t: 'note', text: `Không chia sẻ mã này với bất kỳ ai. ${ignore}` },
  { t: 'p', text: 'Vioi\nHiểu tiền, vui sống.' },
];

export const TEMPLATES: Record<TemplateId, TemplateDef> = {
  otp: {
    category: 'security', subject: 'Mã đăng nhập Vioi của bạn', preheader: 'Mã dùng một lần để đăng nhập Vioi.',
    heading: 'Mã đăng nhập của bạn', reason: REASON_SECURITY, spec: codeSpec, blocks: codeBlocks('Đây là mã xác thực để đăng nhập vào Vioi.', 'Nếu bạn không yêu cầu đăng nhập, bạn có thể bỏ qua email này.'),
  },
  'admin-otp': {
    category: 'security', subject: 'Mã đăng nhập trang quản trị Vioi', preheader: 'Mã dùng một lần cho trang quản trị.',
    heading: 'Mã đăng nhập trang quản trị', reason: REASON_SECURITY, spec: codeSpec, blocks: codeBlocks('Đây là mã xác thực để đăng nhập vào trang quản trị Vioi.', 'Nếu bạn không yêu cầu đăng nhập, bạn có thể bỏ qua email này.'),
  },
  welcome: {
    category: 'transactional', subject: 'Rất vui được gặp bạn!', preheader: 'Bạn có thể bắt đầu bằng một khoản chi nhỏ hôm nay.',
    heading: 'Rất vui được gặp bạn!', reason: REASON_ACCOUNT, spec: { name: NAME },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: 'Cảm ơn bạn đã chọn Vioi. Bạn có thể bắt đầu bằng một khoản chi nhỏ hôm nay, rồi làm quen dần với các tính năng khác theo cách phù hợp với bạn.' },
      { t: 'button', label: 'Khám phá Vioi', url: app('/app') },
      { t: 'p', text: 'Thân mến,\nĐội ngũ Vioi' },
    ],
  },
  'new-login': {
    category: 'security', subject: 'Có lượt đăng nhập mới vào tài khoản Vioi', preheader: 'Bạn vui lòng kiểm tra xem có phải là bạn không.',
    heading: 'Có lượt đăng nhập mới', reason: REASON_SECURITY,
    spec: { device: { kind: 'text', max: 80, required: true }, when: { kind: 'datetime', required: true }, place: { kind: 'text', max: 80 } },
    blocks: v => [
      { t: 'p', text: 'Tài khoản Vioi của bạn vừa được đăng nhập trên một thiết bị.' },
      { t: 'facts', rows: [['Thiết bị', v.device!], ['Thời gian', dateTimeVi(v.when!)], ...(v.place ? [['Khu vực', v.place] as const] : [])] },
      { t: 'p', text: 'Nếu là bạn, không cần làm gì thêm. Nếu bạn không nhận ra thiết bị này, bạn vui lòng đăng xuất các phiên lạ trong mục Bảo mật.' },
      { t: 'button', label: 'Kiểm tra bảo mật', url: app('/app/cai-dat') },
    ],
  },
  'revoked-session': {
    category: 'security', subject: 'Một phiên đăng nhập Vioi đã bị thu hồi', preheader: 'Một thiết bị đã được đăng xuất khỏi tài khoản của bạn.',
    heading: 'Một phiên đăng nhập đã bị thu hồi', reason: REASON_SECURITY,
    spec: { device: { kind: 'text', max: 80, required: true }, when: { kind: 'datetime', required: true }, by: { kind: 'enum', values: ['user', 'system'], required: true } },
    blocks: v => [
      { t: 'p', text: v.by === 'user' ? 'Theo yêu cầu của bạn, một phiên đăng nhập đã được đăng xuất.' : 'Vì lý do an toàn, Vioi đã đăng xuất một phiên đăng nhập khỏi tài khoản của bạn.' },
      { t: 'facts', rows: [['Thiết bị', v.device!], ['Thời gian', dateTimeVi(v.when!)]] },
      { t: 'p', text: 'Nếu bạn không thực hiện việc này, bạn vui lòng kiểm tra các phiên còn lại trong mục Bảo mật.' },
      { t: 'button', label: 'Kiểm tra bảo mật', url: app('/app/cai-dat') },
    ],
  },
  recovery: {
    category: 'security', subject: 'Mã khôi phục tài khoản Vioi', preheader: 'Mã dùng một lần để khôi phục quyền truy cập.',
    heading: 'Khôi phục tài khoản', reason: REASON_SECURITY, spec: codeSpec,
    blocks: codeBlocks('Bạn vừa yêu cầu khôi phục quyền truy cập tài khoản Vioi. Đây là mã xác thực để khôi phục.', 'Nếu bạn không yêu cầu khôi phục, bạn có thể bỏ qua email này.'),
  },
  'group-invite': {
    category: 'transactional', subject: 'Bạn có lời mời chia tiền', preheader: 'Bạn có thể xem lời mời trước khi tham gia.',
    heading: 'Bạn có lời mời chia tiền', reason: REASON_ACCOUNT,
    spec: { inviter: { kind: 'text', max: 60, required: true }, group: { kind: 'text', max: 80, required: true }, inviteUrl: { kind: 'url', required: true } },
    blocks: v => [
      { t: 'p', text: `${v.inviter} đã mời bạn tham gia nhóm “${v.group}” để cùng ghi và chia các khoản chi.` },
      { t: 'p', text: 'Bạn có thể xem lời mời trước khi quyết định tham gia.' },
      { t: 'button', label: 'Xem lời mời', url: v.inviteUrl! },
      { t: 'p', muted: true, text: 'Nếu bạn không quen người này, cứ bỏ qua thư; lời mời sẽ tự hết hạn.' },
    ],
  },
  'budget-warning': {
    category: 'transactional', subject: 'Cùng xem lại ngân sách', preheader: 'Một mục chi đang gần hoặc đã vượt mức bạn đặt ra.',
    heading: 'Cùng xem lại ngân sách', reason: REASON_ACCOUNT,
    spec: { name: NAME, category: { kind: 'text', max: 60, required: true }, percent: { kind: 'int', min: 0, max: 1000, required: true },
      period: { kind: 'text', max: 30, required: true }, spent: { kind: 'money' }, limit: { kind: 'money' }, showAmounts: SHOW },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: `Mục “${v.category}” trong ${v.period} đã dùng ${v.percent}% ngân sách bạn đặt ra. Bạn có thể xem lại các khoản đã ghi và điều chỉnh kế hoạch nếu cần.` },
      ...(amounts(v) && v.spent && v.limit ? [{ t: 'facts', rows: [['Đã chi', moneyVi(v.spent)], ['Ngân sách', moneyVi(v.limit)]] } as Block] : []),
      { t: 'button', label: 'Xem ngân sách', url: app('/app/ke-hoach') },
    ],
  },
  'recurring-bill': {
    category: 'transactional', subject: 'Sắp đến hạn một khoản thanh toán định kỳ', preheader: 'Một khoản thanh toán định kỳ của bạn sắp đến hạn.',
    heading: 'Sắp đến hạn khoản thanh toán định kỳ', reason: REASON_ACCOUNT,
    spec: { name: NAME, bill: { kind: 'text', max: 80, required: true }, due: { kind: 'date', required: true }, amount: { kind: 'money' }, showAmounts: SHOW },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: `Khoản “${v.bill}” sẽ đến hạn vào ${dateVi(v.due!)}. Bạn có thể kiểm tra lại để mọi thứ diễn ra đúng như dự định.` },
      ...(amounts(v) && v.amount ? [{ t: 'facts', rows: [['Số tiền dự kiến', moneyVi(v.amount)]] } as Block] : []),
      { t: 'button', label: 'Xem khoản thanh toán định kỳ', url: app('/app/ke-hoach') },
    ],
  },
  'goal-met': {
    category: 'transactional', subject: 'Chúc mừng, bạn đã đạt mục tiêu!', preheader: 'Một mục tiêu của bạn đã hoàn thành.',
    heading: 'Bạn đã đạt mục tiêu', reason: REASON_ACCOUNT,
    spec: { name: NAME, goal: { kind: 'text', max: 80, required: true }, target: { kind: 'money' }, showAmounts: SHOW },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: `Chúc mừng bạn! Mục tiêu “${v.goal}” đã hoàn thành. Đây là kết quả của sự đều đặn của chính bạn.` },
      ...(amounts(v) && v.target ? [{ t: 'facts', rows: [['Mục tiêu', moneyVi(v.target)]] } as Block] : []),
      { t: 'button', label: 'Xem mục tiêu', url: app('/app/ke-hoach') },
    ],
  },
  'repayment-reminder': {
    category: 'transactional', subject: 'Nhắc nhẹ về một khoản chia tiền', preheader: 'Có một khoản chung đang chờ được thanh toán.',
    heading: 'Nhắc nhẹ về khoản chia tiền', reason: REASON_ACCOUNT,
    spec: { name: NAME, group: { kind: 'text', max: 80, required: true }, to: { kind: 'text', max: 60, required: true }, amount: { kind: 'money' }, showAmounts: SHOW },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: `Trong nhóm “${v.group}”, bạn còn một khoản chia với ${v.to} chưa được ghi nhận là đã thanh toán. Nếu bạn đã trả rồi, bạn chỉ cần đánh dấu trong ứng dụng nhé.` },
      ...(amounts(v) && v.amount ? [{ t: 'facts', rows: [['Số tiền', moneyVi(v.amount)]] } as Block] : []),
      { t: 'button', label: 'Xem nhóm', url: app('/app/chia-tien') },
    ],
  },
  settlement: {
    category: 'transactional', subject: 'Một khoản chia tiền đã được tất toán', preheader: 'Khoản chung trong nhóm của bạn đã được ghi nhận.',
    heading: 'Khoản chia tiền đã tất toán', reason: REASON_ACCOUNT,
    spec: { name: NAME, group: { kind: 'text', max: 80, required: true }, counterparty: { kind: 'text', max: 60, required: true },
      settledOn: { kind: 'date', required: true }, amount: { kind: 'money' }, showAmounts: SHOW },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: `Khoản chia giữa bạn và ${v.counterparty} trong nhóm “${v.group}” đã được tất toán vào ${dateVi(v.settledOn!)}. Cảm ơn bạn đã giữ mọi thứ rõ ràng.` },
      ...(amounts(v) && v.amount ? [{ t: 'facts', rows: [['Số tiền', moneyVi(v.amount)]] } as Block] : []),
      { t: 'button', label: 'Xem nhóm', url: app('/app/chia-tien') },
    ],
  },
  'weekly-digest': {
    category: 'marketing', subject: 'Cùng nhìn lại tuần vừa qua', preheader: 'Báo cáo tuần của bạn đã sẵn sàng.',
    heading: 'Cùng nhìn lại tuần vừa qua', reason: REASON_MARKETING,
    spec: { name: NAME, week: { kind: 'text', max: 40, required: true }, count: { kind: 'int', min: 0, max: 100000, required: true },
      spendChange: { kind: 'int', min: -999, max: 999 }, top: { kind: 'text', max: 60 }, spent: { kind: 'money' }, income: { kind: 'money' }, showAmounts: SHOW },
    blocks: v => {
      const ch = v.spendChange === undefined ? null : Number(v.spendChange);
      const trend = ch === null ? '' : ch === 0 ? ' Mức chi tiêu tương đương tuần trước.' : ch < 0 ? ` Chi tiêu giảm ${-ch}% so với tuần trước.` : ` Chi tiêu tăng ${ch}% so với tuần trước.`;
      const rows: [string, string][] = [['Số giao dịch đã ghi', v.count!]];
      if (v.top) rows.push(['Mục chi nhiều nhất', v.top]);
      if (amounts(v) && v.spent) rows.push(['Tổng chi', moneyVi(v.spent)]);
      if (amounts(v) && v.income) rows.push(['Tổng thu', moneyVi(v.income)]);
      return [
        { t: 'p', text: greet(v) },
        { t: 'p', text: `Báo cáo tuần ${v.week} của bạn đã sẵn sàng.${trend}` },
        { t: 'facts', rows },
        { t: 'button', label: 'Xem báo cáo', url: app('/app') },
      ];
    },
  },
  'ticket-received': {
    category: 'transactional', subject: 'Vioi đã nhận được yêu cầu của bạn', preheader: 'Đội hỗ trợ sẽ phản hồi bạn sớm nhất có thể.',
    heading: 'Chúng tôi đã nhận được yêu cầu', reason: 'Bạn nhận được thư này vì đã gửi yêu cầu hỗ trợ tới Vioi.',
    spec: { name: NAME, ref: { kind: 'ref', required: true }, topic: { kind: 'text', max: 80 } },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: 'Cảm ơn bạn đã liên hệ. Đội hỗ trợ đã nhận được yêu cầu của bạn và sẽ phản hồi sớm nhất có thể.' },
      { t: 'facts', rows: [['Mã yêu cầu', v.ref!], ...(v.topic ? [['Chủ đề', v.topic] as const] : [])] },
      { t: 'p', muted: true, text: 'Bạn vui lòng không gửi mã xác thực, mật khẩu hay ảnh giấy tờ qua thư. Đội hỗ trợ sẽ không bao giờ hỏi những thông tin đó.' },
    ],
  },
  'support-reply': {
    category: 'transactional', subject: 'Đội hỗ trợ Vioi đã trả lời bạn', preheader: 'Bạn có một phản hồi mới cho yêu cầu hỗ trợ.',
    heading: 'Đội hỗ trợ đã trả lời bạn', reason: 'Bạn nhận được thư này vì đã gửi yêu cầu hỗ trợ tới Vioi.',
    spec: { name: NAME, ref: { kind: 'ref', required: true }, agent: { kind: 'text', max: 60 }, message: { kind: 'multiline', max: 2000 }, ticketUrl: { kind: 'url' } },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: `${v.agent ?? 'Đội hỗ trợ Vioi'} đã trả lời yêu cầu ${v.ref} của bạn.` },
      ...(v.message ? [{ t: 'quote', text: v.message } as Block] : []),
      ...(v.ticketUrl ? [{ t: 'button', label: 'Xem yêu cầu', url: v.ticketUrl } as Block] : []),
      { t: 'p', muted: true, text: 'Bạn có thể trả lời thẳng thư này nếu cần bổ sung thêm.' },
    ],
  },
  'apply-received': {
    category: 'transactional', subject: 'Vioi đã nhận được hồ sơ của bạn', preheader: 'Cảm ơn bạn đã ứng tuyển. Đây là những gì sẽ diễn ra tiếp theo.',
    heading: 'Cảm ơn bạn đã ứng tuyển', reason: REASON_APPLY,
    spec: { name: NAME, ref: { kind: 'ref', required: true }, job: JOB },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: `Cảm ơn bạn đã quan tâm đến vị trí ${v.job} tại Vioi. Chúng tôi đã nhận được hồ sơ của bạn và sẽ đọc thật kỹ.` },
      { t: 'facts', rows: [['Mã hồ sơ', v.ref!], ['Vị trí', v.job!]] },
      { t: 'p', text: 'Đội tuyển dụng sẽ phản hồi trong khoảng 7 ngày làm việc. Trong lúc chờ, bạn có thể ghé trang Facebook của Vioi để xem đội ngũ đang làm gì, và thử Vioi trên web để hiểu sản phẩm hơn.' },
      { t: 'button', label: 'Theo dõi Vioi trên Facebook', url: FACEBOOK },
      { t: 'p', text: `Trải nghiệm Vioi: ${ORIGIN}` },
      { t: 'p', text: 'Thân mến,\nĐội tuyển dụng Vioi' },
    ],
  },
  'apply-new': {
    category: 'transactional', subject: 'Có hồ sơ ứng tuyển mới', preheader: 'Một ứng viên vừa nộp hồ sơ qua vioi.app.',
    heading: 'Hồ sơ ứng tuyển mới', reason: 'Thư nội bộ gửi tới hộp thư tuyển dụng của Vioi.',
    spec: { name: { kind: 'text', max: 120, required: true }, ref: { kind: 'ref', required: true }, job: JOB },
    blocks: v => [
      { t: 'p', text: 'Có một hồ sơ mới vừa được gửi qua trang tuyển dụng.' },
      { t: 'facts', rows: [['Mã hồ sơ', v.ref!], ['Vị trí', v.job!], ['Ứng viên', v.name!]] },
      { t: 'button', label: 'Xem trong trang quản trị', url: app('/admin/ung-vien') },
      { t: 'p', muted: true, text: 'Thông tin liên hệ, CV và ghi chú chỉ xem được trong trang quản trị. Ứng viên đã nhận thư xác nhận tự động.' },
    ],
  },
  'apply-followup': {
    category: 'transactional', subject: 'Hồ sơ của bạn vẫn đang được xem xét', preheader: 'Cập nhật ngắn về hồ sơ ứng tuyển của bạn tại Vioi.',
    heading: 'Hồ sơ của bạn đang được xem xét', reason: REASON_APPLY,
    spec: { name: NAME, ref: { kind: 'ref', required: true }, job: JOB },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: `Chúng tôi muốn báo để bạn yên tâm: hồ sơ ${v.ref} cho vị trí ${v.job} vẫn đang được xem xét. Đội tuyển dụng sẽ liên hệ ngay khi có kết quả.` },
      { t: 'p', text: 'Quy trình của Vioi gồm bốn bước: sàng lọc hồ sơ, trò chuyện 30 phút, bài tập hoặc phỏng vấn chuyên môn, và gặp người quản lý. Mỗi bước chúng tôi đều báo kết quả cho bạn, dù là có hay không.' },
      { t: 'p', text: 'Nếu muốn hiểu thêm về cách đội ngũ nghĩ về tiền bạc và sản phẩm, bạn có thể đọc blog của Vioi hoặc theo dõi trang Facebook.' },
      { t: 'button', label: 'Theo dõi Vioi trên Facebook', url: FACEBOOK },
      { t: 'p', text: `Blog Vioi: ${ORIGIN}/blog` },
      { t: 'p', text: 'Thân mến,\nĐội tuyển dụng Vioi' },
    ],
  },
  'apply-update': {
    category: 'transactional', subject: 'Cập nhật về hồ sơ ứng tuyển của bạn', preheader: 'Đội tuyển dụng Vioi có cập nhật mới cho bạn.',
    heading: 'Cập nhật hồ sơ ứng tuyển', reason: REASON_APPLY,
    spec: { name: NAME, ref: { kind: 'ref', required: true }, job: JOB, status: { kind: 'enum', values: Object.keys(STATUS_COPY), required: true } },
    blocks: v => [
      { t: 'p', text: greet(v) },
      { t: 'p', text: STATUS_COPY[v.status!]! },
      { t: 'facts', rows: [['Mã hồ sơ', v.ref!], ['Vị trí', v.job!]] },
      { t: 'p', muted: true, text: 'Bạn có thể trả lời thẳng thư này nếu có câu hỏi.' },
      { t: 'p', text: 'Thân mến,\nĐội tuyển dụng Vioi' },
    ],
  },
};

export const isTemplateId = (s: unknown): s is TemplateId => typeof s === 'string' && (TEMPLATE_IDS as readonly string[]).includes(s);
