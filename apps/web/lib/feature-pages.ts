// The feature groups in one place: the /tinh-nang overview, one detail page per group (/tinh-nang/<slug>) and the
// sitemap all read this. Every line describes what works today (web app, plus the iPhone app where it says so);
// anything not built yet belongs in ../app/(site)/roadmap.ts and is shown as "Sắp có".
import type { Glyph } from '../app/app/icons.tsx';

export interface Group {
  id: string; slug: string; icon: Glyph; name: string; title: string; items: [string, string][];
}
export interface Detail {
  lede: string;                       // one or two sentences under the title
  steps: [string, string][];          // "Bắt đầu thế nào", three short steps
  faq: [string, string][];            // questions people actually ask; shown on the page and in FAQPage data
}

export const GROUPS: Group[] = [
  { id: 'money', slug: 'thu-chi', icon: 'wallet', name: 'Vioi Money', title: 'Thu chi hằng ngày', items: [
    ['Ghi bằng một câu nói', 'Trên web, gõ hoặc nói “65k Highlands sáng nay”. Vioi chuẩn bị sẵn khoản chi với số tiền, danh mục, ví và ngày để bạn xem lại rồi mới lưu. Giọng nói dùng tính năng có sẵn của trình duyệt và chỉ bật khi bạn đồng ý.'],
    ['Gõ nhanh bằng tiếng Việt', '“cà phê 45k”, “lương 25tr”: Vioi điền số tiền, loại và gợi ý danh mục để bạn xem lại trước khi ghi.'],
    ['Bàn phím số có phép tính', 'Cộng, trừ, nhân, chia ngay khi nhập. Phép chia làm tròn đến đồng.'],
    ['Lịch tháng', 'Mỗi ngày một ô với tổng thu chi, ngày chi nhiều được làm nổi bật. Tìm theo ghi chú hoặc danh mục.'],
    ['Tự động gợi ý danh mục', 'Vioi học từ những lần bạn ghi trước và từ khóa quen thuộc để chọn sẵn danh mục. Trên web và iPhone, nếu bạn bật, AI gợi ý thêm khi Vioi chưa nhận ra; AI không tính tiền và không tự ghi sổ.'],
    ['Báo cáo', 'Cơ cấu chi theo danh mục, so với tháng trước, và thu chi từng tháng trong năm.'],
    ['Nhập sao kê CSV', 'Xem trước từng dòng trước khi ghi. Nhập lại cùng tệp không tạo bản trùng.'],
    ['Hủy giao dịch, giữ lịch sử', 'Ghi sai thì hủy giao dịch. Vioi ghi một giao dịch ngược lại; bản gốc và bản hủy đều còn để đối chiếu.'],
  ] },
  { id: 'fx', slug: 'ngoai-te', icon: 'transfer', name: 'Ngoại tệ', title: 'Ngoại tệ và đối soát', items: [
    ['15 loại ngoại tệ', 'USD, EUR, JPY, KRW, CNY, SGD, THB, GBP, AUD, CAD, HKD, TWD, MYR, CHF, NZD. Ví và thẻ giữ số dư bằng đúng loại tiền đó.'],
    ['Quy đổi khi ghi', 'Nhập số tiền bằng ngoại tệ và tỷ giá thực tế khi giao dịch, Vioi cho thấy ngay số đồng tương ứng và lưu cả hai.'],
    ['Tỷ giá của bạn', 'Vioi không tự lấy tỷ giá thị trường. Bạn nhập tỷ giá theo ngày, Vioi nhớ tỷ giá gần nhất bạn đã dùng.'],
    ['Tài sản ròng có ngoại tệ', 'Ví ngoại tệ được quy ra đồng theo tỷ giá mới nhất; chưa có tỷ giá thì Vioi nói rõ, không tự đoán.'],
    ['Đối soát với sao kê', 'Nhập số dư trên sao kê, xem chênh lệch và các giao dịch kể từ lần đối chiếu gần nhất.'],
    ['Điều chỉnh khi bạn chọn', 'Nếu muốn, Vioi ghi một khoản điều chỉnh số dư đúng bằng phần chênh. Không chọn thì chỉ lưu lại để xem sau.'],
  ] },
  { id: 'plan', slug: 'ke-hoach', icon: 'target', name: 'Vioi Plan', title: 'Ngân sách và mục tiêu', items: [
    ['Ngân sách theo danh mục', 'Đặt số tiền tối đa cho từng danh mục chi mỗi tháng, thấy ngay còn bao nhiêu.'],
    ['Mục tiêu tiết kiệm', 'Số tiền cần có và ngày cần đạt, kèm phần trăm đã đạt.'],
    ['Tổng quan tháng', 'Thu, chi, dòng tiền 6 tháng và các khoản lặp lại hằng tháng như tiền nhà, điện, internet.'],
  ] },
  { id: 'together', slug: 'chia-tien', icon: 'users', name: 'Vioi Together', title: 'Chia tiền cùng bạn bè', items: [
    ['Nhóm chia tiền', 'Mỗi chuyến đi hay bữa ăn là một nhóm. Ai trả gì ghi vào, chia đều hoặc theo phần.'],
    ['Cách thanh toán đơn giản nhất', 'Vioi tính số dư từng người và gợi ý số lần chuyển khoản ít nhất.'],
    ['VietQR', 'Kèm thông tin VietQR của người nhận để chuyển khoản nhanh trong app ngân hàng. Bạn bè không cần cài Vioi.'],
  ] },
  { id: 'assets', slug: 'tai-san', icon: 'layers', name: 'Vioi Assets', title: 'Tài sản và khoản vay', items: [
    ['Tài sản ròng', 'Ghi tài sản và khoản nợ để thấy tài sản ròng. Giá trị chưa biết để trống, không bị tính thành 0.'],
    ['Lịch trả nợ', 'Dư nợ giảm dần hoặc trả đều hằng tháng, tách gốc và lãi từng kỳ, làm tròn đến đồng.'],
    ['Công cụ miễn phí', 'Tính lịch trả nợ trên web không cần đăng nhập.'],
  ] },
  { id: 'family', slug: 'so-chung', icon: 'book', name: 'Sổ chung', title: 'Sổ chung với gia đình', items: [
    ['Nhiều thành viên', 'Mời người thân vào sổ với vai trò chủ sổ, quản trị, thành viên hoặc chỉ xem.'],
    ['Mục riêng tư', 'Ví và giao dịch đánh dấu riêng chỉ mình bạn thấy, kể cả với chủ sổ.'],
    ['Ẩn số tiền', 'Một nút để che mọi con số khi mở Vioi ở chỗ đông người.'],
  ] },
  { id: 'safety', slug: 'bao-mat', icon: 'lock', name: 'An toàn', title: 'Bảo mật và dữ liệu', items: [
    ['Đăng nhập bằng mã email', 'Không có mật khẩu để lộ. Bạn có thể bật thêm ứng dụng xác thực (xác thực hai lớp).'],
    ['Quản lý phiên đăng nhập', 'Xem thiết bị đang đăng nhập và đăng xuất từ xa.'],
    ['Tải và xóa dữ liệu', 'Tải dữ liệu của bạn hoặc xóa tài khoản ngay trong Cài đặt.'],
  ] },
];

export const DETAILS: Record<string, Detail> = {
  'thu-chi': {
    lede: 'Ghi một khoản chi mất vài giây: gõ, nói hoặc bấm. Vioi lo phần sắp xếp, bạn chỉ cần xem lại.',
    steps: [
      ['Tạo ví đầu tiên', 'Ví tiền mặt, tài khoản ngân hàng hay thẻ tín dụng. Vioi gợi ý sẵn bộ danh mục chi tiêu quen thuộc.'],
      ['Ghi theo cách bạn quen', 'Gõ “cà phê 45k”, nói một câu, hoặc dùng bàn phím số có phép tính.'],
      ['Xem lại cuối tháng', 'Lịch tháng và báo cáo cho thấy tiền đi đâu, so với tháng trước.'],
    ],
    faq: [
      ['Vioi có tự đọc tin nhắn ngân hàng không?', 'Không. Vioi chỉ ghi những gì bạn nhập hoặc nhập từ tệp sao kê CSV bạn chọn. Vioi không hỏi mật khẩu ngân hàng.'],
      ['Ghi bằng giọng nói có lưu bản ghi âm không?', 'Không. Trình duyệt chuyển tiếng nói thành chữ; Vioi chỉ nhận chữ khi bạn bấm “Đọc câu”, và không lưu gì cho tới khi bạn xác nhận.'],
      ['Ghi nhầm thì sao?', 'Bạn hủy giao dịch đó. Vioi giữ cả bản gốc và bản hủy để số dư luôn đúng và đối chiếu được.'],
    ],
  },
  'ngoai-te': {
    lede: 'Ví đô, thẻ yên, tiền đi du lịch: mỗi ví giữ đúng loại tiền của nó, và Vioi cho bạn thấy tất cả quy ra đồng.',
    steps: [
      ['Tạo ví ngoại tệ', 'Chọn một trong 15 loại tiền khi tạo ví.'],
      ['Ghi kèm tỷ giá', 'Nhập số tiền và tỷ giá thực tế khi giao dịch. Vioi lưu cả hai con số.'],
      ['Đối soát định kỳ', 'Nhập số dư trên sao kê, Vioi cho thấy phần chênh và các giao dịch liên quan.'],
    ],
    faq: [
      ['Vioi có tự cập nhật tỷ giá không?', 'Không. Tỷ giá do bạn nhập theo ngày, vì tỷ giá mỗi ngân hàng mỗi khác. Vioi nhớ tỷ giá lần trước để bạn đỡ gõ lại.'],
      ['Chưa có tỷ giá thì tài sản ròng tính thế nào?', 'Vioi ghi rõ là chưa quy đổi được, không tự đoán một con số.'],
    ],
  },
  'ke-hoach': {
    lede: 'Đặt ngân sách cho từng danh mục chi và một vài mục tiêu tiết kiệm. Vioi cho bạn biết còn lại bao nhiêu, không phán xét.',
    steps: [
      ['Chọn vài danh mục chi lớn', 'Ăn uống, đi lại, mua sắm. Bắt đầu với 3 đến 5 danh mục là đủ.'],
      ['Đặt ngân sách tháng', 'Vioi cho thấy đã dùng bao nhiêu phần trăm ngay trên Tổng quan.'],
      ['Thêm một mục tiêu', 'Ví dụ quỹ dự phòng 30 triệu trước tháng 6. Vioi theo dõi phần đã đạt.'],
    ],
    faq: [
      ['Vượt ngân sách thì sao?', 'Vioi hiện rõ phần vượt để bạn tự điều chỉnh. Không có gì bị khóa hay chặn.'],
      ['Mục tiêu có tự chuyển tiền không?', 'Không. Vioi không chuyển tiền thay bạn; bạn ghi khoản góp vào mục tiêu khi đã chuyển.'],
    ],
  },
  'chia-tien': {
    lede: 'Đi chơi, ăn chung, ở ghép: ghi ai trả gì, Vioi tính ai nợ ai và cách thanh toán đơn giản nhất.',
    steps: [
      ['Tạo nhóm', 'Mỗi chuyến đi hay bữa ăn là một nhóm. Thêm tên bạn bè, họ không cần cài Vioi.'],
      ['Ghi từng khoản', 'Ai trả, bao nhiêu, chia đều hay theo phần.'],
      ['Chốt sổ', 'Vioi gợi ý ít lần chuyển khoản nhất, kèm thông tin VietQR của người nhận.'],
    ],
    faq: [
      ['Bạn bè có phải cài Vioi không?', 'Không. Bạn có thể quản lý nhóm một mình và gửi kết quả cho mọi người.'],
      ['Chia lẻ đến đồng có lệch không?', 'Vioi tính bằng số nguyên đến đồng, nên tổng các phần luôn khớp đúng với số tiền đã trả.'],
    ],
  },
  'tai-san': {
    lede: 'Nhà, xe, sổ tiết kiệm, khoản vay: ghi một lần để thấy tài sản ròng và lịch trả nợ từng tháng.',
    steps: [
      ['Ghi tài sản', 'Tên, giá trị ước tính và ngày ước tính. Chưa biết giá trị thì để trống.'],
      ['Thêm khoản vay', 'Số tiền, lãi suất, thời hạn vay và cách trả. Vioi tách gốc và lãi từng kỳ.'],
      ['Theo dõi tài sản ròng', 'Tổng tài sản trừ nợ, cập nhật khi bạn ghi thêm.'],
    ],
    faq: [
      ['Vioi có định giá nhà giúp tôi không?', 'Chưa. Giá trị do bạn nhập. Vioi không đưa ra định giá hay lời khuyên đầu tư.'],
      ['Công cụ tính lịch trả nợ có cần đăng nhập không?', 'Không. Công cụ trên web dùng miễn phí, không cần tài khoản.'],
    ],
  },
  'so-chung': {
    lede: 'Một cuốn sổ cho cả nhà, với quyền rõ ràng và những mục riêng tư chỉ mình bạn thấy.',
    steps: [
      ['Mời người thân', 'Gửi lời mời và chọn vai trò: quản trị, thành viên hoặc chỉ xem.'],
      ['Đánh dấu mục riêng', 'Ví hay giao dịch riêng tư chỉ bạn thấy, kể cả với chủ sổ.'],
      ['Ẩn số tiền khi cần', 'Một nút để che mọi con số ở chỗ đông người.'],
    ],
    faq: [
      ['Chủ sổ có xem được mục riêng tư của tôi không?', 'Không. Quyền này được kiểm tra ở máy chủ và cơ sở dữ liệu, không chỉ ẩn trên giao diện.'],
      ['Người chỉ xem có sửa được sổ không?', 'Không. Vai trò chỉ xem đọc được các mục chung nhưng không ghi, sửa hay hủy giao dịch.'],
    ],
  },
  'bao-mat': {
    lede: 'Dữ liệu tiền bạc cần được giữ cẩn thận. Vioi không dùng mật khẩu và cho bạn toàn quyền với dữ liệu của mình.',
    steps: [
      ['Đăng nhập bằng mã email', 'Mỗi lần một mã mới, hết hạn sau ít phút.'],
      ['Bật xác thực hai lớp', 'Thêm ứng dụng xác thực trong Cài đặt nếu bạn muốn.'],
      ['Kiểm soát dữ liệu', 'Xem phiên đăng nhập, tải dữ liệu, hoặc xóa tài khoản bất kỳ lúc nào.'],
    ],
    faq: [
      ['Vioi có bán dữ liệu của tôi không?', 'Không. Xem chi tiết ở trang Quyền riêng tư.'],
      ['AI có đọc sổ của tôi không?', 'Chỉ khi bạn bật gợi ý danh mục bằng AI, và chỉ phần chữ ghi chú đã được lược thông tin nhạy cảm. AI không tính tiền và không tự ghi sổ.'],
    ],
  },
};

export const groupBySlug = (slug: string) => GROUPS.find(g => g.slug === slug);
