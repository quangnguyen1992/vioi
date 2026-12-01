// Blog posts written by the Vioi team. Bodies are small typed blocks rather than markdown so the page needs no
// parser and nothing can inject HTML. Examples use round, made-up numbers and are general guidance, not personal
// financial advice; product claims must match what lib/features.ts says works today.
import type { Glyph } from '../app/app/icons.tsx';
import type { Tone } from '../app/(site)/banner.tsx';

export type Block =
  | { p: string }
  | { h2: string }
  | { ul: string[] }
  | { ol: string[] }
  | { callout: string }
  | { table: { head: string[]; rows: string[][]; num?: number[] } };

export interface Post {
  slug: string; title: string; excerpt: string; date: string; minutes: number;
  tag: string; glyph: Glyph; tone: Tone; body: Block[];
  cta?: { href: string; label: string };
}

export const POSTS: Post[] = [
  {
    slug: 'ghi-chi-tieu-bang-mot-cau-noi',
    title: 'Ghi chi tiêu bằng một câu nói',
    excerpt: 'Gõ hoặc nói “65k Highlands sáng nay”, Vioi chuẩn bị sẵn khoản chi để bạn xem lại rồi mới lưu.',
    date: '2026-12-01', minutes: 3, tag: 'Sản phẩm', glyph: 'mic', tone: 'forest',
    cta: { href: '/tinh-nang/thu-chi', label: 'Xem tính năng Thu chi' },
    body: [
      { p: 'Lý do phổ biến nhất khiến người ta bỏ ghi chép chi tiêu là ngại mở ứng dụng, chọn danh mục, gõ số rồi chọn ngày. Mỗi lần chỉ vài giây, nhưng ngày nào cũng vậy thì rất dễ nản. Vì thế bản web của Vioi có thêm một cách ghi mới: bạn chỉ cần một câu.' },
      { h2: 'Cách dùng' },
      { ol: [
        'Mở thẻ Thu chi trên web, gõ một câu như “ăn phở tối hôm qua 50k” vào ô ghi nhanh. Nếu trình duyệt hỗ trợ, bạn có thể bấm micro và nói.',
        'Bấm “Đọc câu”. Vioi đọc số tiền, ngày, ghi chú và gợi ý nhóm chi dựa trên những lần bạn ghi trước.',
        'Xem lại bản nháp, sửa gì cũng được: số tiền, nhóm, ví, ngày. Chỉ khi bạn bấm “Xác nhận lưu” thì khoản chi mới vào sổ.',
      ] },
      { h2: 'Vioi hiểu được những gì' },
      { ul: [
        'Số tiền kiểu nói hằng ngày: 65k, 1tr2, 5tr5, 1 triệu rưỡi, 200 nghìn đồng.',
        'Ngày tương đối: hôm nay, sáng nay, tối qua, hôm kia, tối hôm qua.',
        'Phần còn lại thành ghi chú, ví dụ “Highlands” hay “Tiền nhà”.',
      ] },
      { h2: 'Về giọng nói và quyền riêng tư' },
      { p: 'Vioi dùng tính năng nhận giọng nói có sẵn của trình duyệt. Tiếng nói của bạn do nhà phát triển trình duyệt xử lý, ví dụ Google với Chrome hay Apple với Safari. Vì vậy lần đầu bấm micro, Vioi hỏi bạn có đồng ý không. Vioi không nhận và không lưu bản ghi âm; chữ nghe được chỉ điền vào ô để bạn đọc lại.' },
      { callout: 'Số tiền luôn do quy tắc cố định của Vioi đọc, không do AI. Nếu bạn bật gợi ý AI, AI chỉ được gợi ý nhóm chi khi Vioi chưa nhận ra, và không bao giờ tự lưu.' },
    ],
  },
  {
    slug: 'quy-tac-50-30-20-voi-luong-viet-nam',
    title: 'Quy tắc 50/30/20 với mức lương ở Việt Nam',
    excerpt: 'Một cách chia thu nhập dễ nhớ, và cách điều chỉnh khi tiền nhà ở Hà Nội hay TP.HCM đã chiếm gần nửa lương.',
    date: '2026-11-24', minutes: 5, tag: 'Kiến thức', glyph: 'pie', tone: 'lime',
    cta: { href: '/tinh-nang/ke-hoach', label: 'Đặt hạn mức trong Vioi' },
    body: [
      { p: 'Quy tắc 50/30/20 chia thu nhập sau thuế thành ba phần: 50% cho nhu cầu thiết yếu, 30% cho mong muốn cá nhân và 20% để tiết kiệm hoặc trả nợ. Nó không hoàn hảo, nhưng đủ đơn giản để bắt đầu.' },
      { h2: 'Ví dụ với thu nhập 15 triệu đồng mỗi tháng' },
      { table: { head: ['Phần', 'Tỷ lệ', 'Số tiền'], num: [2], rows: [
        ['Thiết yếu: nhà, ăn, đi lại, điện nước', '50%', '7.500.000 ₫'],
        ['Mong muốn: cà phê, mua sắm, giải trí', '30%', '4.500.000 ₫'],
        ['Tiết kiệm hoặc trả nợ', '20%', '3.000.000 ₫'],
      ] } },
      { h2: 'Khi phần thiết yếu vượt 50%' },
      { p: 'Ở thành phố lớn, riêng tiền thuê nhà có thể chiếm 30 đến 40% thu nhập. Khi đó bạn có thể dùng 60/20/20 hoặc 70/10/20 một thời gian. Điều quan trọng là giữ phần tiết kiệm đều đặn, kể cả khi con số nhỏ hơn bạn mong muốn.' },
      { h2: 'Làm sao để biết mình đang ở đâu' },
      { ol: [
        'Ghi chi tiêu trong một tháng, không cần sửa thói quen ngay.',
        'Cuối tháng xem cơ cấu chi theo danh mục và cộng các nhóm thành ba phần.',
        'Đặt hạn mức cho hai, ba danh mục lệch nhiều nhất, không cần đặt cho tất cả.',
      ] },
      { callout: 'Đây là gợi ý chung để tham khảo, không phải tư vấn tài chính cho hoàn cảnh riêng của bạn.' },
    ],
  },
  {
    slug: 'chia-tien-du-lich-nhom-khong-mat-long',
    title: 'Chia tiền đi chơi nhóm mà không mất lòng',
    excerpt: 'Bốn người, ba người trả tiền, một người chưa trả gì. Cách tính để chỉ cần ba lần chuyển khoản.',
    date: '2026-11-17', minutes: 4, tag: 'Mẹo', glyph: 'travel', tone: 'sand',
    cta: { href: '/tinh-nang/chia-tien', label: 'Xem tính năng Chia tiền' },
    body: [
      { p: 'Chuyến đi vui nhất cũng có thể kết thúc bằng một cuộc tính toán ngượng ngùng. Cách tránh đơn giản là ghi ngay ai trả gì, rồi cuối chuyến tính số dư từng người thay vì tính từng khoản một.' },
      { h2: 'Một ví dụ' },
      { p: 'Nhóm bốn người đi Đà Lạt. An trả khách sạn 4.800.000 ₫, Bình trả ăn uống 1.200.000 ₫, Chi trả xăng xe 800.000 ₫, Dũng chưa trả gì. Tổng 6.800.000 ₫, chia đều mỗi người 1.700.000 ₫.' },
      { table: { head: ['Người', 'Đã trả', 'Phần của mình', 'Số dư'], num: [1, 2, 3], rows: [
        ['An', '4.800.000', '1.700.000', '+3.100.000'],
        ['Bình', '1.200.000', '1.700.000', '−500.000'],
        ['Chi', '800.000', '1.700.000', '−900.000'],
        ['Dũng', '0', '1.700.000', '−1.700.000'],
      ] } },
      { p: 'Chỉ cần ba lần chuyển: Dũng chuyển An 1.700.000 ₫, Chi chuyển An 900.000 ₫, Bình chuyển An 500.000 ₫. Không ai phải chuyển qua lại cho nhau.' },
      { h2: 'Ba thói quen giúp nhóm vui vẻ' },
      { ul: [
        'Thống nhất trước cách chia: chia đều, hay theo phần với người không uống, người ở ít đêm hơn.',
        'Ghi ngay khi trả, kèm ảnh hóa đơn nếu cần, đừng đợi về nhà mới nhớ.',
        'Gửi kèm thông tin chuyển khoản để mọi người trả ngay trong hôm đó.',
      ] },
      { p: 'Trong Vioi, mỗi chuyến đi là một nhóm chi tiêu. Vioi tính số dư từng người, gợi ý ít lần chuyển nhất và kèm VietQR của người nhận. Bạn bè không cần cài Vioi.' },
    ],
  },
  {
    slug: 'quy-du-phong-bao-nhieu-la-du',
    title: 'Quỹ dự phòng: bao nhiêu là đủ?',
    excerpt: 'Con số 3 đến 6 tháng chi tiêu từ đâu ra, tính thế nào cho đúng với bạn, và nên để quỹ ở đâu.',
    date: '2026-11-10', minutes: 5, tag: 'Kiến thức', glyph: 'target', tone: 'clay',
    cta: { href: '/tinh-nang/ke-hoach', label: 'Tạo mục tiêu tiết kiệm' },
    body: [
      { p: 'Quỹ dự phòng là khoản tiền để dành cho những việc không báo trước: mất việc, ốm đau, xe hỏng. Mục đích của nó không phải sinh lời mà là để bạn không phải vay nóng hay bán tài sản vội.' },
      { h2: 'Tính theo chi tiêu, không theo thu nhập' },
      { p: 'Lời khuyên phổ biến là giữ từ 3 đến 6 tháng chi tiêu thiết yếu. Nếu mỗi tháng bạn cần khoảng 10.000.000 ₫ cho nhà, ăn uống, đi lại và các khoản bắt buộc, quỹ dự phòng nên ở khoảng 30.000.000 ₫ đến 60.000.000 ₫.' },
      { h2: 'Khi nào nên giữ nhiều hơn' },
      { ul: [
        'Thu nhập không đều, ví dụ làm tự do hoặc kinh doanh.',
        'Bạn là nguồn thu chính của gia đình, hoặc có người phụ thuộc.',
        'Công việc trong ngành dễ biến động.',
      ] },
      { h2: 'Bắt đầu từ con số nhỏ' },
      { p: 'Đừng để con số lớn làm bạn nản. Hãy đặt mốc đầu tiên là một tháng chi tiêu, rồi tăng dần. Để quỹ ở nơi rút được nhanh và ít rủi ro, tách khỏi tài khoản tiêu hằng ngày để khỏi lỡ tay dùng.' },
      { callout: 'Đây là gợi ý chung để tham khảo, không phải tư vấn tài chính cho hoàn cảnh riêng của bạn.' },
    ],
  },
  {
    slug: 'vioi-tuyen-dung-2026',
    title: 'Vioi đang tuyển ba vị trí',
    excerpt: 'Software Developer, UI/UX Tester và Financial Supervisor. Cùng làm một ứng dụng tiền bạc cẩn thận cho người Việt.',
    date: '2026-12-01', minutes: 2, tag: 'Tuyển dụng', glyph: 'users', tone: 'forest',
    cta: { href: '/careers', label: 'Xem các vị trí đang tuyển' },
    body: [
      { p: 'Vioi là ứng dụng quản lý tiền cá nhân và gia đình do Clever Academy phát triển, thuộc VNIS Group. Chúng tôi làm sản phẩm theo cách hơi chậm và cẩn thận: mỗi con số phải đúng đến từng đồng, mỗi dòng chữ phải nói thật về những gì sản phẩm làm được.' },
      { h2: 'Các vị trí đang mở' },
      { ul: [
        'Software Developer: xây tính năng mới trên web và API, viết kiểm thử cho mọi phép tính tiền.',
        'UI/UX Tester: thử sản phẩm như người dùng thật, trên nhiều thiết bị, và tìm chỗ khó hiểu trước khi người dùng gặp.',
        'Financial Supervisor: rà soát logic tài chính, nội dung kiến thức và các quy trình liên quan đến tiền.',
      ] },
      { p: 'Bạn ứng tuyển ngay trên trang Tuyển dụng, chỉ cần tên, email và đường dẫn CV. Vioi gửi email xác nhận khi nhận được hồ sơ và phản hồi mọi ứng viên.' },
    ],
  },
];

export const postBySlug = (slug: string) => POSTS.find(p => p.slug === slug);
export const sortedPosts = () => [...POSTS].sort((a, b) => b.date.localeCompare(a.date));
