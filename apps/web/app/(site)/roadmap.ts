// The Vioi roadmap as shown on the public site (home, features, pricing). Everything here is NOT available yet
// and is always rendered with the "Sắp có" mark and no purchase action. Source: docs/PRICING.md (stages and
// tiers), docs/PRODUCT.md and docs/PROPERTY.md (scope). When a line ships, move it into the live copy of the
// page that describes it and delete it here; never leave a shipped feature marked "Sắp có" or the reverse.
import type { Glyph } from '../app/icons.tsx';

export type RoadmapItem = { icon: Glyph; name: string; body: string };
export type RoadmapStage = { id: string; when: string; title: string; plan: string; items: RoadmapItem[] };

export const ROADMAP: RoadmapStage[] = [
  {
    id: 'tiep-theo', when: 'Tiếp theo', title: 'Bớt phải gõ tay', plan: 'Miễn phí và Plus',
    items: [
      { icon: 'inbox', name: 'Vioi Inbox', body: 'Một địa chỉ email riêng để chuyển tiếp hoá đơn điện tử. Vioi đọc và soạn sẵn giao dịch, bạn duyệt rồi mới ghi.' },
      { icon: 'upload', name: 'Chụp hoá đơn', body: 'Chụp ảnh hoá đơn giấy, Vioi điền số tiền, ngày và nơi bán để bạn xem lại.' },
      { icon: 'calendar', name: 'Bản tin thu chi', body: 'Tóm tắt hằng tuần hoặc hằng tháng gửi qua email: tiêu gì nhiều, ngân sách nào sắp chạm.' },
      { icon: 'transfer', name: 'Widget và Android', body: 'Ghi một khoản từ widget trên màn hình chính, và ứng dụng Vioi cho Android.' },
    ],
  },
  {
    id: 'sau-do', when: 'Sau đó', title: 'Thấy trước dòng tiền', plan: 'Pro và Gia đình',
    items: [
      { icon: 'link', name: 'Vioi Connect', body: 'Đồng bộ giao dịch ngân hàng qua đối tác được cấp phép. Vioi vẫn không hỏi mật khẩu ngân hàng của bạn.' },
      { icon: 'layers', name: 'Dự báo và thử sức chịu', body: 'Dự báo dòng tiền vài tháng tới, thử xem khoản vay chịu được nếu lãi suất tăng hay thu nhập giảm.' },
      { icon: 'chart', name: 'Đầu tư, xe cộ, giấy tờ', body: 'Theo dõi danh mục đầu tư, ô tô và xe máy, cất giấy tờ quan trọng có mã hoá.' },
      { icon: 'users', name: 'Gói Gia đình', body: 'Một gói cho tối đa 5 người trong cùng sổ chung, mỗi người vẫn có mục riêng tư.' },
    ],
  },
  {
    id: 'nha-dat', when: 'Khi đủ dữ liệu', title: 'Hiểu căn nhà của bạn', plan: 'Mua theo từng báo cáo',
    items: [
      { icon: 'home', name: 'Vioi Property', body: 'Báo cáo tham khảo về một căn nhà, căn hộ hay mảnh đất: giá giao dịch quanh đó, bằng chứng đi kèm, mức độ chắc chắn. Không phải thẩm định giá.' },
    ],
  },
];
