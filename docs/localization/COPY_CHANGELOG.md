# Nhật ký thay đổi nội dung tiếng Việt

Nhánh `feat/vi-localization`, 01/12/2026. Mỗi dòng: file, trước, sau, lý do, mức (P0–P3, định nghĩa trong [AUDIT_REPORT.md](AUDIT_REPORT.md)).

Không đổi: công thức tài chính, schema, route, API contract, mã lỗi, giá, quyền lợi gói, migration 0001–0015.

## 1. Chuẩn hóa chính tả toàn repo (web, finance-core)

87 thay thế dấu thanh kiểu cũ sang kiểu mới (hoá → hóa, xoá → xóa, khoá → khóa, huỷ → hủy, tuỳ → tùy, thoả → thỏa, khoẻ → khỏe…) và "hàng tháng" → "hằng tháng" trong chuỗi hiển thị. Không đụng migration, chú thích mã, slug. `packages/finance-core/src/categorize.ts`: tên danh mục mặc định "Hoá đơn" → "Hóa đơn", "Sức khoẻ" → "Sức khỏe" (so khớp dùng `plain()` bỏ dấu nên không ảnh hưởng nhận diện; danh mục đã lưu trong DB giữ tên cũ).

## 2. Web (apps/web): 177 thay đổi có ghi lý do

### `apps/web/app/(site)/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| description: 'Sổ thu chi cho người Việt: ghi bằng tiếng Việt quen thuộc, ngoại tệ có quy đổi, đối soát với sao kê, ngân sách, chia tiền với bạn bè, tài sản và khoản vay của cả nhà.', | description: 'Ứng dụng quản lý tài chính cá nhân và gia đình cho người Việt: ghi thu chi bằng tiếng Việt quen thuộc, lên ngân sách và mục tiêu tiết kiệm, chia tiền với bạn bè, theo dõi tài sản và khoản vay.', | SEO: định vị là ứng dụng quản lý tài chính cá nhân và gia đình, không chỉ sổ thu chi (brief §2) | P1 |
| <span className="dot" aria-hidden="true" />Sổ thu chi cho người Việt</p> | <span className="dot" aria-hidden="true" />Quản lý tài chính dành cho người Việt</p> | Brief §6 eyebrow | P1 |
| <p className="lede">Vioi ghi thu chi bằng tiếng Việt quen thuộc, quy đổi ngoại tệ, đối soát với sao kê, chia tiền với bạn bè và theo dõi tài sản của cả nhà ở một nơi.</p> | <p className="lede">Quản lý thu chi, lên kế hoạch tiết kiệm, chia tiền cùng bạn bè và theo dõi tài sản của cả gia đình. Tất cả trong một ứng dụng đơn giản, dễ dùng.</p> | Brief §6 description | P2 |
| className="btn">Dùng thử trên web</Link>               <Link href="/tinh-nang" className="textlink">Xem các tính năng</Link> | className="btn">Bắt đầu miễn phí</Link>               <Link href="/tinh-nang" className="textlink">Khám phá Vioi</Link> | CTA thống nhất (brief §6, §7) | P2 |
| <li><Icon name="check" size={16} />Ghi chép miễn phí</li>               <li><Icon name="check" size={16} />Không hỏi mật khẩu ngân hàng</li> | <li><Icon name="check" size={16} />Miễn phí ghi chép</li>               <li><Icon name="check" size={16} />Không cần thẻ để bắt đầu</li>               <li><Icon name="check" size={16} />Không yêu cầu mật khẩu ngân hàng</ | Trust indicators theo brief §6; cả ba đã kiểm: đăng nhập bằng email, không có bước nhập thẻ, không có tích hợp ngân hàng | P2 |
| title: 'Ghi một khoản chi trong vài giây',     body: 'Gõ “phở 50k” hay “lương 25tr”, hoặc bấm trên bàn phím số có sẵn phép cộng trừ nhân chia. Lịch tháng cho thấy ngày nào tiêu nhiều, bấm vào là thấy từng khoản.',     po | title: 'Ghi chi tiêu, dễ như nhắn tin',     body: 'Chỉ cần nhập “cà phê 45k” hay “lương 25tr”, Vioi sẽ nhận diện số tiền và gợi ý danh mục phù hợp. Bạn chỉ cần kiểm tra và lưu lại. Lịch tháng cho thấy ngày nào chi nhiều, | Brief §6 Vioi Money; luồng câu ghi nhanh có thẻ nháp xác nhận trước khi lưu | P2 |
| id: 'ngoai-te', eyebrow: 'Ngoại tệ và đối soát', title: 'Tiêu bằng đô, sổ vẫn tính bằng đồng',     body: 'Ví USD, EUR, JPY và 12 loại tiền khác. Ghi khoản chi bằng ngoại tệ theo tỷ giá bạn được áp, Vioi quy ra đồng và gi | id: 'ngoai-te', eyebrow: 'Ngoại tệ và đối chiếu số dư', title: 'Chi tiêu ở đâu, quản lý ở đó',     body: 'Dù dùng tiền Việt hay ngoại tệ, bạn vẫn theo dõi được các khoản chi và số dư tài khoản tại một nơi. Vioi có ví USD | Brief §5, §6: bỏ “tỷ giá bạn được áp”, “lần khớp trước”, “bút toán” trên trang marketing | P1 |
| title: 'Biết còn bao nhiêu trước khi tiêu',     body: 'Đặt hạn mức cho từng danh mục mỗi tháng và mục tiêu tiết kiệm có hạn chót. Vioi cho thấy phần còn lại và khoản nào đã vượt.',     points: ['Hạn mức riêng cho từng da | title: 'Tiết kiệm có mục tiêu, chi tiêu có kế hoạch',     body: 'Lên ngân sách hằng tháng cho từng danh mục, theo dõi số tiền còn lại và từng bước thực hiện những mục tiêu quan trọng của bạn.',     points: ['Ngân sách ri | Brief §5, §6: “hạn chót” → “thời hạn”, “hạn mức” → “ngân sách” | P1 |
| title: 'Đi chơi xong, chia tiền không ngại',     body: 'Ai trả gì cứ ghi vào nhóm. Vioi tính mỗi người còn nợ bao nhiêu và gợi ý cách trả ít lần chuyển khoản nhất, kèm thông tin VietQR của người nhận.', | title: 'Chia tiền dễ dàng, vui trọn cuộc hẹn',     body: 'Từ bữa ăn cùng bạn bè đến chuyến du lịch, ai trả gì cứ ghi vào nhóm. Vioi tính mỗi người cần trả bao nhiêu, gợi ý cách thanh toán ít lần chuyển khoản nhất và hiện | Brief §6 Vioi Together; nói rõ người dùng tự chuyển trong app ngân hàng (Vioi không chuyển tiền) | P2 |
| title: 'Cả nhà có bao nhiêu, nợ bao nhiêu',     body: 'Ghi tài sản và khoản vay để thấy tài sản ròng. Lịch trả nợ tách gốc và lãi từng tháng, theo dư nợ giảm dần hoặc trả đều. Giá trị chưa biết để trống, không bị tính th | title: 'Hiểu rõ tài sản bạn đang có',     body: 'Theo dõi tài sản, tiền tiết kiệm và các khoản vay để có cái nhìn đầy đủ hơn về tình hình tài chính của mình. Lịch trả nợ tách tiền gốc và tiền lãi từng tháng, theo dư nợ g | Brief §5, §6: “Cả nhà có bao nhiêu, nợ bao nhiêu”, “mục riêng vẫn riêng”; tỷ giá lấy từ sổ (routes/fx.ts latestRates), không phải dữ liệu thị trường | P1 |
| <h2 id="l-h">Sổ sách tính như kế toán, đọc như nhật ký</h2>           <div className="ledger-grid">             <div><span className="big">Số nguyên</span><h3>cho mọi số tiền</h3><p>Số tiền lưu bằng đồng hoặc xu, không d | <h2 id="l-h">Chính xác trong tính toán, đơn giản khi sử dụng</h2>           <p className="lede">Vioi giúp bạn theo dõi các giao dịch và số dư một cách nhất quán, đồng thời lưu lại lịch sử để bạn dễ dàng kiểm tra khi cần. | Brief §6 Financial accuracy: không đưa số thập phân trôi nổi, bút toán hai vế, ràng buộc CSDL lên landing page | P1 |
| <h2 id="p-h">Tiền của bạn, dữ liệu của bạn</h2> | <h2 id="p-h">An tâm quản lý tiền bạc</h2> | Brief §6 Privacy | P2 |
| <h3>Mục riêng là riêng</h3> | <h3>Bảo vệ thông tin tài chính riêng tư</h3> | Brief §5 “Mục riêng là riêng” | P1 |
| Vioi không bán dữ liệu.</p></li>         </ul> | Vioi không bán dữ liệu.</p></li>         </ul>         <p><Link href="/privacy" className="textlink">Vioi lưu những gì và bạn có những quyền gì</Link></p> | Dẫn tới chính sách thật (brief §6: trình bày rõ dữ liệu và quyền, đối chiếu chính sách) | P2 |
| <h2 id="r-h" className="rv">Sổ sách miễn phí hôm nay, bớt việc tay hơn ngày mai</h2>         <p className="lede rv">Ghi chép trên Vioi luôn miễn phí. Những gì Vioi đang làm tiếp sẽ vào các gói Plus, Pro và Gia đình, chỉ  | <h2 id="r-h" className="rv">Vioi đang không ngừng hoàn thiện</h2>         <p className="lede rv">Những tính năng mới đang được phát triển để giúp bạn tiết kiệm thời gian, hiểu rõ tình hình tài chính và chủ động hơn trong | Brief §5 “Chỉ khi đã chạy thật”, §6 Roadmap | P1 |
| <h2 id="w-h">Nhận tin từ Vioi</h2>             <p className="lede">Dùng Vioi trên web ngay hôm nay. Để lại email, Vioi báo bạn khi ứng dụng iPhone có trên App Store.</p> | <h2 id="w-h">Nhận thông báo khi ra mắt</h2>             <p className="lede">Bạn có thể dùng Vioi trên web ngay hôm nay. Để lại email để Vioi báo khi ứng dụng iPhone có mặt trên App Store.</p> | CTA “Nhận thông báo khi ra mắt” (brief §7) | P2 |
| always marked "Sắp có" and never offered for sale | always marked "Sắp có" and never offered for sale | Comment khớp nhãn thật | P3 |

### `apps/web/app/(site)/pricing/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| description: 'Ghi chép trên Vioi luôn miễn phí. Vioi Plus 29.000đ/tháng hoặc 249.000đ/năm cho người ủng hộ sớm, mở bán cùng ứng dụng iPhone. Pro, Gia đình và báo cáo nhà đất sắp có.' | description: 'Quản lý tài chính miễn phí trên Vioi. Vioi Plus 29.000 ₫/tháng hoặc 249.000 ₫/năm cho người dùng đăng ký sớm, mở đăng ký cùng ứng dụng iPhone. Vioi Pro, Vioi Gia đình và báo cáo nhà đất sắp có.' | Plus chưa mở đăng ký (app iPhone chưa lên App Store, HANDOFF: phiên bản 1.0.0 PREPARE_FOR_SUBMISSION); “người ủng hộ sớm” → “người dùng đăng ký sớm” (brief §5) | P0 |
| type Plan = { key: string; name: string; price: string; per: string; alt?: string; note: string; soon?: true; items: Line[] }; | type Plan = { key: string; name: string; price: string; per: string; alt?: string; note: string; soon?: true; /** status mark for a plan that exists but cannot be bought yet */ pending?: string; items: Line[] }; | Thêm nhãn trạng thái cho gói chưa mở đăng ký | P0 |
| { t: 'Danh mục tự nhận theo lịch sử và từ khóa của bạn' }, | { t: 'Tự động gợi ý danh mục theo lịch sử và từ khóa của bạn' }, | Brief §5 “Danh mục tự nhận” | P1 |
| alt: 'hoặc 249.000 ₫ mỗi năm. Giá cho người ủng hộ sớm.',     note: 'Mở bán cùng ứng dụng Vioi trên App Store, thanh toán qua Apple. Hạn mức áp dụng cho tài khoản, dùng được cả trên web.', | alt: 'hoặc 249.000 ₫ mỗi năm. Giá cho người dùng đăng ký sớm.', pending: 'Chưa mở đăng ký',     note: 'Mở đăng ký cùng ứng dụng Vioi trên App Store, thanh toán qua Apple. Hạn mức áp dụng cho tài khoản, dùng được cả trên  | Plus chưa mua được: gắn nhãn “Chưa mở đăng ký”; “người ủng hộ sớm” → “người dùng đăng ký sớm”; “mở bán” → “mở đăng ký” | P0 |
| note: 'Chưa bán. Giá có thể đổi, chỉ chốt khi Vioi Connect sẵn sàng.', | note: 'Chưa mở đăng ký. Giá có thể thay đổi và chỉ chốt khi Vioi Connect sẵn sàng.', | Brief §5 “Chưa bán” → “Chưa mở đăng ký” | P1 |
| { t: 'Dự báo dòng tiền, thử sức chịu của khoản vay', soon: true }, | { t: 'Dự báo dòng tiền, đánh giá khả năng chi trả khoản vay theo kịch bản', soon: true }, | Brief §5 “thử sức chịu” → đánh giá khả năng chi trả theo kịch bản | P1 |
| note: 'Chưa bán. Một người trả, cả sổ chung cùng dùng.', | note: 'Chưa mở đăng ký. Một người trả phí, cả sổ chung cùng dùng.', | Brief §5 “Chưa bán” | P1 |
| ['Không khóa', 'tính năng đang có', 'Ghi chép, ngân sách, chia tiền, tài sản và sổ chung luôn miễn phí. Gói trả phí chỉ thêm, không lấy đi thứ gì của bản miễn phí.'],   ['Giữ giá', 'cho người đến sớm', 'Khi Plus có thêm  | ['Giữ nguyên', 'các quyền lợi miễn phí', 'Ghi chép, ngân sách, chia tiền, tài sản và sổ chung luôn miễn phí. Gói trả phí chỉ thêm tính năng, không lấy đi quyền lợi nào của bản miễn phí.'],   ['Giữ giá', 'cho người đăng k | Brief §5 “Không khoá tính năng đang có” → “Giữ nguyên các quyền lợi miễn phí”; “người đến sớm”; bỏ “từ bây giờ” vì Plus chưa mở đăng ký (CẦN CHỦ DỰ ÁN DUYỆT: câu cam kết giữ giá) | P1 |
| Bạn hủy bất cứ lúc nào trong Cài đặt > Apple ID > Đăng ký, gói vẫn dùng đến hết kỳ đã trả. | Bạn có thể hủy bất cứ lúc nào trong Cài đặt > Apple ID > Đăng ký; gói vẫn dùng được đến hết kỳ đã trả. | Câu tự nhiên hơn | P3 |
| Sổ sách miễn phí, trả phí cho phần Vioi làm thay bạn</h1>           <p className="lede rise" style={{ ['--d' as string]: 2 }}>Mọi tính năng ghi chép đều miễn phí, không giới hạn thời gian, không cần thẻ. Các gói trả phí  | Quản lý tài chính miễn phí. Nâng cấp khi bạn cần nhiều hơn.</h1>           <p className="lede rise" style={{ ['--d' as string]: 2 }}>Bắt đầu với các tính năng quản lý tài chính miễn phí của Vioi, không giới hạn thời gian | Tiêu đề và mô tả theo brief §7; sửa câu sai trạng thái “Hôm nay bạn dùng được ... Vioi Plus” | P0 |
| Bốn gói: Miễn phí dùng ngay, Plus mở bán cùng ứng dụng iPhone</h2> | Bốn gói: Miễn phí dùng ngay, Plus mở đăng ký cùng ứng dụng iPhone</h2> | “mở bán” → “mở đăng ký” (Plus chưa mua được) | P0 |
| <h3 id={`plan-${p.key}`}>{p.name}{p.soon && <Soon />}</h3> | <h3 id={`plan-${p.key}`}>{p.name}{p.soon && <Soon />}{p.pending && <Soon label={p.pending} />}</h3> | Hiện nhãn “Chưa mở đăng ký” trên thẻ Plus | P0 |
| Phần đánh dấu “Sắp có” chưa bán và chưa thu tiền; giá dự kiến có thể đổi trước khi ra mắt, và Vioi sẽ báo trước. | Phần đánh dấu “Sắp có” chưa mở đăng ký và chưa thu tiền; giá dự kiến có thể thay đổi trước khi ra mắt và Vioi sẽ thông báo trước. | “chưa bán” → “chưa mở đăng ký” | P1 |
| Trả phí thì khác gì?</h2> | Gói trả phí khác gì bản miễn phí?</h2> | Tiêu đề phần so sánh rõ hơn | P2 |
| <h2>Mở cuốn sổ đầu tiên</h2>           <div className="actions"><Link href="/app/dang-nhap" className="btn">Dùng trên web</Link><Link href="/support" className="textlink">Có câu hỏi? Hỏi Vioi</Link></div> | <h2>Bắt đầu quản lý tài chính</h2>           <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link><Link href="/support" className="textlink">Bạn có câu hỏi? Liên hệ Vioi</Link></div | Brief §5 “Mở cuốn sổ đầu tiên”; CTA thống nhất | P1 |
| Tính năng nào xong, Vioi chuyển nó lên phần “Có ngay”. | Tính năng nào hoàn thành sẽ được chuyển lên phần “Có ngay”. | Câu tự nhiên hơn | P3 |
| // Only Free and Vioi Plus can be used today; | // Only Free can be used today; Vioi Plus is priced but opens with the App Store release (`pending` mark); | Comment khớp trạng thái | P3 |

### `apps/web/app/(site)/roadmap.ts`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| title: 'Bớt phải gõ tay' | title: 'Ghi chép tự động, tiết kiệm thời gian' | Brief §5 “Bớt phải gõ tay” | P1 |
| tiêu gì nhiều, ngân sách nào sắp chạm. | khoản chi lớn nhất, danh mục nào sắp vượt ngân sách. | Brief §5 “Ngân sách nào sắp chạm”; tránh “tiêu gì nhiều” mang tính phán xét | P1 |
| name: 'Dự báo và thử sức chịu', body: 'Dự báo dòng tiền vài tháng tới, thử xem khoản vay chịu được nếu lãi suất tăng hay thu nhập giảm.' | name: 'Dự báo tài chính và đánh giá khả năng chi trả', body: 'Dự báo dòng tiền vài tháng tới và đánh giá khả năng trả khoản vay theo kịch bản lãi suất tăng hoặc thu nhập giảm.' | Brief §5 “Dự báo và thử sức chịu” | P1 |
| title: 'Hiểu căn nhà của bạn' | title: 'Hiểu rõ giá trị bất động sản của bạn' | Brief §5 “Hiểu căn nhà của bạn” | P1 |

### `apps/web/app/(site)/vignettes.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| <div className="settle-h">Cách trả gọn nhất</div> | <div className="settle-h">Cách thanh toán đơn giản nhất</div> | Brief §5 “Cách trả gọn nhất” | P1 |

### `apps/web/app/(site)/forms.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| 'Không gửi được. Bạn kiểm tra kết nối rồi thử lại nhé.' | 'Chưa gửi được. Vui lòng kiểm tra kết nối mạng và thử lại.' | Lỗi: nêu việc nên làm, bỏ “nhé” | P2 |
| aria-label="Nhận tin ra mắt" | aria-label="Nhận thông báo khi ra mắt" | CTA theo glossary “Nhận thông báo khi ra mắt” | P1 |
| <button disabled={state.kind === 'busy' \|\| !consent}>Nhận tin ra mắt</button> | <button disabled={state.kind === 'busy' \|\| !consent}>Nhận thông báo khi ra mắt</button> | CTA theo glossary | P1 |
| Mình đồng ý để Vioi lưu email này và gửi tin khi ra mắt, | Tôi đồng ý để Vioi lưu email này và gửi thông báo khi ra mắt, | Văn bản đồng ý: “Mình” → “Tôi” (người dùng tự xưng). Chỉ đổi đại từ, nội dung giữ nguyên. CẦN CHỦ DỰ ÁN DUYỆT (văn bản đồng ý) | P2 |
| placeholder="Bạn đừng gửi mật khẩu, mã OTP hay số tài khoản ngân hàng qua đây nhé." | placeholder="Không gửi mật khẩu, mã đăng nhập hay số tài khoản ngân hàng qua biểu mẫu này." | Không dùng “OTP” trên giao diện người dùng; bỏ “nhé” | P2 |
| Mình đồng ý để Vioi lưu tin nhắn này tối đa 24 tháng | Tôi đồng ý để Vioi lưu tin nhắn này tối đa 24 tháng | Văn bản đồng ý: chỉ đổi đại từ. CẦN CHỦ DỰ ÁN DUYỆT | P2 |
| Mình đồng ý để Vioi lưu hồ sơ này tối đa 12 tháng | Tôi đồng ý để Vioi lưu hồ sơ này tối đa 12 tháng | Văn bản đồng ý: chỉ đổi đại từ. CẦN CHỦ DỰ ÁN DUYỆT | P2 |

### `apps/web/lib/feature-pages.ts`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| ['Danh mục tự nhận', | ['Tự động gợi ý danh mục', | Brief §5 “Danh mục tự nhận” | P1 |
| ['Đảo bút toán', 'Không xóa lịch sử. Ghi sai thì đảo, bản gốc và bản đảo đều còn để đối chiếu.'], | ['Hủy giao dịch, giữ lịch sử', 'Ghi sai thì hủy giao dịch. Vioi ghi một giao dịch ngược lại; bản gốc và bản hủy đều còn để đối chiếu.'], | Hủy giao dịch theo brief §9 (đảo bút toán, giữ lịch sử) | P1 |
| xem chênh lệch và các giao dịch từ lần khớp trước. | xem chênh lệch và các giao dịch kể từ lần đối chiếu gần nhất. | Brief §5 “Từ lần khớp trước” | P1 |
| ['Cách trả gọn nhất', 'Vioi tính số dư từng người và gợi ý ít lần chuyển khoản nhất.'], | ['Cách thanh toán đơn giản nhất', 'Vioi tính số dư từng người và gợi ý số lần chuyển khoản ít nhất.'], | Brief §5 “Cách trả gọn nhất” | P1 |
| 'Bạn đảo bút toán. Vioi giữ cả bản gốc và bản đảo để sổ luôn khớp và đối chiếu được.' | 'Bạn hủy giao dịch đó. Vioi giữ cả bản gốc và bản hủy để số dư luôn đúng và đối chiếu được.' | Hủy giao dịch theo brief §9 | P1 |
| không ghi, sửa hay đảo bút toán. | không ghi, sửa hay hủy giao dịch. | Hủy giao dịch theo brief §9 | P2 |
| với số tiền, nhóm, ví và ngày để bạn xem lại | với số tiền, danh mục, ví và ngày để bạn xem lại | “nhóm” → “danh mục” (glossary) | P2 |
| ngày tiêu nhiều nổi bật. | ngày chi nhiều được làm nổi bật. | Không phán xét: “ngày tiêu nhiều” → “ngày chi nhiều” | P2 |
| Nhập số tiền bằng ngoại tệ và tỷ giá bạn được áp, | Nhập số tiền bằng ngoại tệ và tỷ giá thực tế khi giao dịch, | Brief §5 “Tỷ giá bạn được áp” | P1 |
| Bạn nhập tỷ giá theo ngày, Vioi nhớ tỷ giá dùng lần trước. | Bạn nhập tỷ giá theo ngày, Vioi nhớ tỷ giá gần nhất bạn đã dùng. | Nói đúng hành vi latestRates(): tỷ giá gần nhất trong sổ | P2 |
| Vioi ghi một bút toán điều chỉnh đúng bằng phần chênh. | Vioi ghi một khoản điều chỉnh số dư đúng bằng phần chênh. | Không dùng “bút toán” trên giao diện người dùng | P2 |
| title: 'Ngân sách và mục tiêu', items: [     ['Hạn mức theo danh mục', | title: 'Ngân sách và mục tiêu', items: [     ['Ngân sách theo danh mục', | Glossary: Ngân sách; “Hạn mức” chỉ cho con số | P2 |
| ['Nhóm chi tiêu', 'Mỗi chuyến đi | ['Nhóm chia tiền', 'Mỗi chuyến đi | Chia tiền dùng “nhóm chia tiền” (khớp email group-invite) | P2 |
| để chuyển khoản cho nhanh. Bạn bè không cần cài Vioi. | để chuyển khoản nhanh trong app ngân hàng. Bạn bè không cần cài Vioi. | Câu tự nhiên hơn | P3 |
| ['Đăng nhập bằng mã email', 'Không mật khẩu để lộ. Bật thêm ứng dụng xác thực (TOTP) nếu muốn.'], | ['Đăng nhập bằng mã email', 'Không có mật khẩu để lộ. Bạn có thể bật thêm ứng dụng xác thực (xác thực hai lớp).'], | Không mật khẩu; bỏ “TOTP” trên marketing | P2 |
| Nhập số tiền và tỷ giá bạn thực sự được áp. | Nhập số tiền và tỷ giá thực tế khi giao dịch. | Brief §5 “Tỷ giá bạn được áp” | P1 |
| lede: 'Đặt hạn mức cho từng nhóm chi và một vài mục tiêu tiết kiệm. Vioi nhắc bạn còn bao nhiêu, không phán xét.' | lede: 'Đặt ngân sách cho từng danh mục chi và một vài mục tiêu tiết kiệm. Vioi cho bạn biết còn lại bao nhiêu, không phán xét.' | Glossary: ngân sách / danh mục | P2 |
| ['Chọn vài nhóm chi lớn', 'Ăn uống, đi lại, mua sắm. Bắt đầu với 3 đến 5 nhóm là đủ.'],       ['Đặt hạn mức tháng', | ['Chọn vài danh mục chi lớn', 'Ăn uống, đi lại, mua sắm. Bắt đầu với 3 đến 5 danh mục là đủ.'],       ['Đặt ngân sách tháng', | Glossary: danh mục | P2 |
| ['Vượt hạn mức thì sao?', | ['Vượt ngân sách thì sao?', | Glossary | P2 |
| Vioi tính ai nợ ai và cách trả gọn nhất.' | Vioi tính ai nợ ai và cách thanh toán đơn giản nhất.' | Brief §5 “Cách trả gọn nhất” | P1 |
| ['Thêm khoản vay', 'Số tiền, lãi suất, kỳ hạn và cách trả. | ['Thêm khoản vay', 'Số tiền, lãi suất, thời hạn vay và cách trả. | Glossary: “Kỳ hạn” chỉ cho tiền gửi | P2 |
| ['Ghi tài sản', 'Tên, giá trị ước tính và ngày định giá. Chưa biết giá thì để trống.'], | ['Ghi tài sản', 'Tên, giá trị ước tính và ngày ước tính. Chưa biết giá trị thì để trống.'], | Ước tính không phải thẩm định; “định giá” tránh hiểu là thẩm định | P1 |
| ['Bật xác thực hai lớp', 'Thêm ứng dụng xác thực (TOTP) trong Cài đặt nếu bạn muốn.'], | ['Bật xác thực hai lớp', 'Thêm ứng dụng xác thực trong Cài đặt nếu bạn muốn.'], | Bỏ “TOTP” trên marketing | P2 |

### `apps/web/app/app/thu-chi/parts.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| aria-label={`Đảo bút toán ${title} ${dayLabel(day)}`} title="Đảo bút toán" | aria-label={`Hủy giao dịch ${title} ${dayLabel(day)}`} title="Hủy giao dịch" | Hủy giao dịch theo brief §9 | P1 |
| className="tag">bút toán đảo< | className="tag">giao dịch hủy< | Hủy giao dịch thay cho thuật ngữ kế toán | P1 |
| className="tag">đã đảo< | className="tag">đã hủy< | Hủy giao dịch thay cho thuật ngữ kế toán | P1 |

### `apps/web/app/app/thu-chi/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| confirm('Đảo bút toán này? Vioi ghi một bút toán ngược lại, bản gốc vẫn được giữ.') | confirm('Hủy giao dịch này? Vioi ghi một giao dịch ngược lại để số dư trở về như trước; bản gốc vẫn còn trong lịch sử.') | Hộp xác nhận theo brief §9: nêu hậu quả thật, không phải xóa vĩnh viễn | P1 |
| say('Đã đảo bút toán.') | say('Đã hủy giao dịch.') | Thành công theo brief §9 | P1 |

### `apps/web/lib/api.ts`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| invalid_code: 'Mã chưa đúng hoặc đã hết hạn. Bạn thử lại nhé.', | invalid_code: 'Mã xác thực không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc yêu cầu mã mới.', | Lỗi: giọng chuẩn, bỏ “nhé” | P2 |
| rate_limited: 'Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại nhé.', | rate_limited: 'Bạn thao tác quá nhanh. Vui lòng đợi một chút rồi thử lại.', | Lỗi: giọng chuẩn | P2 |
| unauthenticated: 'Phiên đăng nhập đã hết. Bạn đăng nhập lại nhé.', | unauthenticated: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', | Brief §9 mẫu lỗi phiên | P2 |
| Bạn xin người mời gửi link mới nhé. | Vui lòng nhờ người mời gửi lời mời mới. | Lỗi: giọng chuẩn, “link” → “lời mời” | P2 |
| invariant_violation: 'Số liệu chưa khớp. Bạn kiểm tra lại giúp Vioi nhé.', | invariant_violation: 'Số liệu chưa khớp. Vui lòng kiểm tra lại số tiền trước khi lưu.', | Lỗi: rõ việc nên làm | P2 |
| forbidden: 'Vai trò của bạn trong sổ này chưa có quyền làm việc này.', | forbidden: 'Bạn chưa có quyền thực hiện thao tác này trong sổ.', | Brief §9 mẫu lỗi quyền | P2 |
| Bạn tải lại trang rồi thử lại nhé. | Vui lòng tải lại trang và thử lại. | Lỗi: giọng chuẩn | P2 |
| Bạn đăng nhập lại rồi quay về trang này nhé. | Vui lòng đăng nhập lại rồi quay về trang này. | Lỗi: giọng chuẩn | P2 |
| rời sổ) rồi thử lại nhé. | rời sổ) rồi thử lại. | Lỗi: giọng chuẩn | P2 |
| 'Vioi đang gặp sự cố. Bạn thử lại sau ít phút nhé.' | 'Vioi đang gặp sự cố. Vui lòng thử lại sau ít phút.' | Lỗi máy chủ | P2 |
| 'Đã chạm giới hạn cho phép | 'Bạn đã đạt giới hạn cho phép | “Đã chạm giới hạn” → rõ hơn | P3 |

### `apps/web/app/app/{dang-nhap,thu-chi,ke-hoach}/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Không kết nối được. Bạn thử lại nhé. | Chưa thể kết nối. Vui lòng kiểm tra mạng và thử lại. | Lỗi mạng chung theo brief §9 (sed, 3 file) | P2 |

### `apps/web/app/not-found.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Bạn thử quay lại trang chủ nhé. | Vui lòng quay lại trang chủ. | Bỏ “nhé”, giọng thống nhất | P3 |

### `apps/web/app/app/thu-chi/danh-muc.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| 'Tệp lớn hơn 500 KB. Bạn chia nhỏ tệp nhé.' | 'Tệp lớn hơn 500 KB. Vui lòng chia nhỏ tệp rồi tải lên lại.' | Bỏ “nhé” | P3 |

### `apps/web/app/app/thu-chi/ghi.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Bạn chuyển qua một ví VND nhé. | Vui lòng chuyển qua một ví VND. | Bỏ “nhé” | P3 |
| 'Chưa có danh mục. Bạn tạo ở thẻ Danh mục nhé.' | 'Chưa có danh mục. Tạo danh mục ở thẻ Danh mục để bắt đầu ghi.' | Trạng thái trống: nêu việc tiếp theo | P2 |
| 'Nhập tỷ giá bạn được áp' | 'Nhập tỷ giá thực tế khi giao dịch' | Glossary: tỷ giá thực tế khi giao dịch | P2 |

### `apps/web/app/app/thu-chi/nhap-nhanh.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Bạn mở quyền micro cho trang này rồi thử lại nhé. | Vui lòng cho phép trang này dùng micro rồi thử lại. | Bỏ “nhé” | P3 |
| 'Trình duyệt này đang tắt nhận giọng nói. Bạn gõ câu vào ô nhé.' | 'Trình duyệt này đang tắt nhận giọng nói. Bạn có thể gõ câu vào ô.' | Bỏ “nhé” | P3 |
| Bạn bấm micro rồi nói lại nhé. | Bấm micro rồi nói lại. | Bỏ “nhé” | P3 |
| 'Vioi không tìm thấy micro trên máy này. Bạn gõ câu vào ô nhé.' | 'Vioi không tìm thấy micro trên máy này. Bạn có thể gõ câu vào ô.' | Bỏ “nhé” | P3 |
| dịch vụ nhận giọng nói của trình duyệt. Bạn gõ câu vào ô nhé.' | dịch vụ nhận giọng nói của trình duyệt. Bạn có thể gõ câu vào ô.' | Bỏ “nhé” | P3 |
| 'Trình duyệt này chưa nghe được tiếng Việt. Bạn gõ câu vào ô nhé.' | 'Trình duyệt này chưa hỗ trợ nhận giọng nói tiếng Việt. Bạn có thể gõ câu vào ô.' | Bỏ “nhé” | P3 |
| 'Vioi chưa nghe rõ. Bạn thử lại hoặc gõ câu vào ô nhé.' | 'Vioi chưa nghe rõ. Vui lòng thử lại hoặc gõ câu vào ô.' | Bỏ “nhé” | P3 |
| say('Chưa bật được micro. Bạn thử lại nhé.') | say('Chưa bật được micro. Vui lòng thử lại.') | Bỏ “nhé” | P3 |
| {!cat ? 'Bạn chọn nhóm giúp Vioi, rồi xem lại trước khi lưu nhé.'           : suggested && d.source === 'ai' ? `Nhóm ${cat.name} do AI gợi ý. Bạn xem lại trước khi lưu nhé.`           : suggested && d.source === 'history | {!cat ? 'Chọn danh mục, rồi kiểm tra thông tin trước khi lưu.'           : suggested && d.source === 'ai' ? `Danh mục ${cat.name} do AI gợi ý. Kiểm tra thông tin trước khi lưu.`           : suggested && d.source === 'his | “Nhóm” → “Danh mục” (glossary); AI chỉ gợi ý, người dùng xác nhận | P1 |
| Tạo ví ở thẻ Danh mục nhé. | Tạo ví ở thẻ Danh mục. | Bỏ “nhé” | P3 |
| 'Nhóm thu nhập' : 'Nhóm chi tiêu' | 'Danh mục thu' : 'Danh mục chi' | Glossary: Danh mục (nhóm chỉ cho chia tiền) | P1 |
| >Chọn nhóm…< | >Chọn danh mục…< | Glossary: Danh mục | P1 |

### `apps/web/app/app/moi/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Link mời chưa đúng. Bạn mở lại đúng link người mời gửi nhé. | Đường dẫn lời mời chưa đúng. Vui lòng mở lại đúng đường dẫn người mời đã gửi. | “Link” → “đường dẫn”, bỏ “nhé” | P2 |

### `apps/web/app/app/tai-san/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Bạn kiểm tra lại các giá trị đã nhập nhé. | Vui lòng kiểm tra lại các giá trị đã nhập. | Bỏ “nhé” | P3 |
| ' Thêm căn nhà, chiếc xe hay sổ tiết kiệm ở cuối trang nhé.' | ' Thêm tài sản như nhà, xe hay sổ tiết kiệm ở cuối trang để theo dõi tài sản ròng.' | Trạng thái trống theo brief §9 | P2 |
| <h1>Tài sản & khoản vay</h1> | <h1>Tài sản và khoản vay</h1> | “&” → “và” trong tiêu đề | P3 |
| <label>Kỳ hạn (tháng) | <label>Thời hạn vay (tháng) | Glossary: Thời hạn vay (kỳ hạn chỉ cho tiền gửi) | P2 |

### `apps/web/lib/household.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Bạn liên hệ hỗ trợ giúp Vioi nhé. | Vui lòng liên hệ bộ phận hỗ trợ của Vioi. | Bỏ “nhé” | P3 |

### `apps/web/lib/modules.ts`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| // The desktop sidebar names all 21 modules in English with a Vietnamese subtitle. | // The desktop sidebar names all 21 modules by their Vietnamese label (`vi`); `label` is the Design Kit key name. | Comment khớp hành vi mới | P3 |
| { key: 'wealth', label: 'Tài sản' },   { key: 'life', label: 'Cuộc sống & kế hoạch' },   { key: 'workspace', label: 'Không gian' }, | { key: 'wealth', label: 'Tài sản và khoản vay' },   { key: 'life', label: 'Kế hoạch và cuộc sống' },   { key: 'workspace', label: 'Khác' }, | Nhãn nhóm: bỏ “&”, “Không gian” khó hiểu | P2 |
| vi: 'Tìm hiểu nhà đất' | vi: 'Phân tích nhà đất' | Tên module theo brief §3 | P1 |
| vi: 'Kế hoạch và mục tiêu' | vi: 'Kế hoạch tài chính' | Tên module theo brief §3 | P1 |
| vi: 'Hộp thư hóa đơn' | vi: 'Hộp thư giao dịch' | Tên module theo brief §3 | P1 |
| vi: 'Hỏi Vioi' | vi: 'Trợ lý tài chính AI' | Tên module theo brief §3 | P1 |
| vi: 'Kết nối dịch vụ' | vi: 'Kết nối ngân hàng' | Tên module theo brief §3 | P1 |
| vi: 'Cài đặt và bảo mật' | vi: 'Cài đặt' | Nhãn ngắn gọn | P2 |
| label: 'More', vi: 'Tất cả' | label: 'More', vi: 'Thêm' | Tab điều hướng theo brief §8 | P1 |

### `apps/web/app/app/shell.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| <Icon name={m.icon} /><span>{m.label}</span><span className="soon-tag">Sắp có</span></span></li> | <Icon name={m.icon} /><span>{m.vi}</span><span className="soon-tag">Sắp có</span></span></li> | Sidebar desktop hiện nhãn tiếng Anh (Dashboard, Money…); đổi sang nhãn tiếng Việt | P0 |
| className="mod" title={m.vi} aria-current={on ? 'page' : undefined}><Icon name={m.icon} /><span>{m.label}</span> | className="mod" aria-current={on ? 'page' : undefined}><Icon name={m.icon} /><span>{m.vi}</span> | Sidebar desktop hiện nhãn tiếng Anh | P0 |

### `apps/web/app/app/them/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| <h1>Tất cả</h1> | <h1>Tất cả tính năng</h1> | Tiêu đề màn Thêm | P1 |
| Các phần khác của Vioi. Phần ghi &ldquo;Sắp có&rdquo; đang được làm, chưa dùng được. | Các phần khác của Vioi. Mục ghi &ldquo;Sắp có&rdquo; đang được phát triển và chưa dùng được. | Câu mô tả rõ trạng thái | P2 |
| <span>{m.vi}<small>{m.label}</small></span>               </ModuleLink> | <span>{m.vi}</span>               </ModuleLink> | Bỏ dòng phụ tiếng Anh | P1 |
| <span>{m.vi}<small>{m.label}</small></span>                 <span className="soon-tag"> | <span>{m.vi}</span>                 <span className="soon-tag"> | Bỏ dòng phụ tiếng Anh | P1 |
| <span>Sổ & thành viên<small>Books & members</small></span> | <span>Sổ chung và thành viên</span> | Bỏ “Books & members” tiếng Anh | P1 |
| // "Tất cả" (the More tab on a phone) | // "Thêm" (the More tab on a phone) | Comment | P3 |

### `apps/web/lib/features.ts`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| subtitle: 'Nhà đất và giấy tờ' | subtitle: 'Phân tích nhà đất' | Khớp glossary module | P2 |
| subtitle: 'Hóa đơn và email' | subtitle: 'Hộp thư giao dịch' | Khớp glossary module | P2 |
| subtitle: 'Trợ lý tài chính' | subtitle: 'Trợ lý tài chính AI' | Khớp glossary module | P2 |
| subtitle: 'Kết nối tài khoản' | subtitle: 'Kết nối ngân hàng' | Khớp glossary module | P2 |

### `apps/web/app/(site)/gioi-thieu/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| description: 'Vioi là sổ thu chi cho người Việt, do Clever Academy phát triển. Vì sao Vioi ra đời và những nguyên tắc Vioi giữ.' | description: 'Vioi là ứng dụng quản lý tài chính cá nhân và gia đình cho người Việt, do Clever Academy phát triển. Vì sao Vioi ra đời và những nguyên tắc Vioi theo đuổi.' | Định vị: ứng dụng quản lý tài chính cá nhân và gia đình, không chỉ sổ thu chi | P1 |
| ['Ghi như mình vẫn nói', | ['Ghi theo cách bạn vẫn nói', | “mình” → câu không đại từ; không dùng “cân hai vế” (double-entry) trên marketing | P2 |
| 'Mọi số tiền là số nguyên, mỗi giao dịch cân hai vế, làm tròn một lần theo một quy tắc. Sai một đồng là lỗi, không phải chuyện nhỏ.' | 'Mọi số tiền được tính chính xác đến từng đồng và làm tròn theo một quy tắc thống nhất. Sai một đồng là lỗi, không phải chuyện nhỏ.' | Bỏ thuật ngữ kế toán kép trên marketing | P2 |
| Trong sổ chung, mục riêng vẫn là riêng.' | Trong sổ chung, mục riêng tư chỉ mình bạn thấy.' | Brief §5 “Mục riêng là riêng” | P1 |
| Tính năng nào chưa xong, Vioi chưa hứa.' | Tính năng chưa hoàn thiện luôn được ghi “Sắp có”.' | Câu tự nhiên hơn | P2 |
| <h1>Một cuốn sổ tiền cho cả nhà, viết bằng tiếng Việt</h1> | <h1>Quản lý tài chính cho cả nhà, bằng tiếng Việt</h1> | Định vị quản lý tài chính | P1 |
| chứ không phải để tiêu ít hơn mức mình muốn. | chứ không phải để chi tiêu ít hơn mức bạn muốn. | Bài giới thiệu thương hiệu: “mình” → “bạn” | P2 |
| <h2>Mở cuốn sổ đầu tiên</h2>           <div className="actions"><Link href="/app/dang-nhap" className="btn">Dùng thử trên web</Link> | <h2>Bắt đầu quản lý tài chính</h2>           <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link> | Brief §5 “Mở cuốn sổ đầu tiên”; CTA thống nhất | P1 |

### `apps/web/app/(site)/tinh-nang/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Những gì đang làm nằm riêng ở phần Lộ trình cuối trang, | Những gì đang phát triển nằm riêng ở phần Lộ trình cuối trang, | Câu tự nhiên hơn | P2 |
| <h2 id="lo-trinh-h">Vioi đang làm gì tiếp</h2> | <h2 id="lo-trinh-h">Vioi đang phát triển những gì</h2> | Câu tự nhiên hơn | P2 |
| <h2>Thử với sổ của bạn</h2>           <div className="actions"><Link href="/app/dang-nhap" className="btn">Dùng thử trên web</Link> | <h2>Bắt đầu quản lý tài chính</h2>           <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link> | CTA thống nhất | P1 |

### `apps/web/app/(site)/tools/loan/page.tsx, tinh-nang/[slug]/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Dùng thử trên web | Bắt đầu miễn phí | CTA thống nhất theo brief §7 (sed, 3 chỗ) | P1 |

### `apps/web/app/(site)/tinh-nang/[slug]/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| <h2>Thử với sổ của bạn</h2> | <h2>Bắt đầu quản lý tài chính</h2> | CTA band thống nhất | P2 |

### `apps/web/app/(site)/tools/loan/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| ['Trả đều mỗi tháng', 'Mỗi tháng trả gần như cùng một số tiền, | ['Trả góp đều hằng tháng', 'Mỗi tháng trả gần như cùng một số tiền, | Glossary/Brief §5: trả góp đều hằng tháng | P1 |
| nên bạn đối chiếu với hợp đồng vay. | nên hãy đối chiếu với hợp đồng vay của bạn. | Câu tự nhiên hơn | P3 |
| để bạn thấy cả nhà thật sự có bao nhiêu. | giúp bạn hiểu rõ tài sản và các khoản nợ. | Brief §5 “Cả nhà có bao nhiêu, nợ bao nhiêu” → “Hiểu rõ tài sản và các khoản nợ” | P1 |

### `apps/web/app/(site)/tools/loan/calculator.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Nếu chọn trả đều mỗi tháng | Nếu chọn trả góp đều hằng tháng | Glossary: trả góp đều hằng tháng | P2 |

### `apps/web/app/(site)/support/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| 'Không. Bạn tự ghi khoản chi hoặc nhập tệp CSV tải từ ngân hàng. Vioi không hỏi và không lưu mật khẩu ngân hàng.' | 'Chưa. Hiện bạn tự ghi khoản chi hoặc nhập tệp sao kê CSV tải từ ngân hàng. Kết nối ngân hàng (Vioi Connect) đang được phát triển. Vioi không hỏi và không lưu mật khẩu ngân hàng.' | Nói đúng trạng thái Vioi Connect (Sắp có) | P1 |
| 'Bằng email. Vioi gửi một mã dùng một lần, bạn nhập mã là vào. Bạn có thể bật thêm ứng dụng xác thực (TOTP) cho chắc.' | 'Bằng email. Vioi gửi một mã xác thực dùng một lần, bạn nhập mã để đăng nhập. Bạn có thể bật thêm ứng dụng xác thực để tăng bảo mật.' | Bỏ “TOTP”, “cho chắc” suồng sã | P2 |
| 'Vioi tính theo đúng công thức dư nợ giảm dần hoặc trả đều, làm tròn đến đồng. Ngân hàng có thể tính khác một chút do phí, ngày trả hay lãi thả nổi, nên bạn dùng để tham khảo và đối chiếu với hợp đồng vay.' | 'Vioi tính theo đúng phương thức dư nợ giảm dần hoặc trả góp đều hằng tháng, làm tròn đến đồng. Ngân hàng có thể tính khác một chút do phí, ngày trả hay lãi suất thả nổi, nên bạn hãy dùng kết quả để tham khảo và đối chiế | Glossary: trả góp đều hằng tháng; câu rõ hơn | P2 |
| >Bạn cần gì, cứ hỏi</h1> | >Vioi có thể giúp gì cho bạn?</h1> | Tiêu đề lịch sự hơn | P2 |
| Câu nào chưa có, bạn nhắn cho Vioi, Vioi trả lời bằng email trong vài ngày làm việc. | Nếu chưa tìm thấy câu trả lời, bạn hãy nhắn cho Vioi; Vioi sẽ trả lời qua email trong vài ngày làm việc. | Câu tự nhiên hơn | P3 |

### `apps/web/app/(site)/careers/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Cùng làm một cuốn sổ tiền cho người Việt</h1> | Cùng chúng tôi xây dựng ứng dụng tài chính cho người Việt</h1> | Tuyển dụng dùng “chúng tôi” (brief §2); định vị quản lý tài chính | P2 |
| ['Vioi đọc hết', 'Mọi lời giới thiệu đều được đọc. Vioi chỉ liên hệ khi có vị trí phù hợp với bạn.'], | ['Chúng tôi đọc mọi thư', 'Mọi lời giới thiệu đều được đọc. Chúng tôi sẽ liên hệ khi có vị trí phù hợp với bạn.'], | “chúng tôi” trong tuyển dụng | P2 |
| Nếu bạn muốn làm cùng Vioi sau này, gửi trước đôi dòng giới thiệu. | Nếu bạn muốn làm cùng chúng tôi sau này, hãy gửi trước đôi dòng giới thiệu. | “chúng tôi” trong tuyển dụng | P3 |
| <h2>Vioi làm việc theo vài nguyên tắc</h2> | <h2>Những nguyên tắc chúng tôi theo đuổi</h2> | Câu tự nhiên hơn | P3 |
| >Đọc những điều Vioi giữ</Link> | >Đọc các nguyên tắc của Vioi</Link> | Câu tự nhiên hơn | P3 |

### `apps/web/app/app/ke-hoach/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| danh mục chi ở Money trước | danh mục chi ở Thu chi trước | Tên module tiếng Việt (Money → Thu chi) | P1 |
| ` · hạn ${g.dueOn | ` · thời hạn ${g.dueOn | Glossary: Thời hạn cho mục tiêu | P2 |
| <label>Hạn (không bắt buộc) | <label>Thời hạn (không bắt buộc) | Glossary: Thời hạn cho mục tiêu | P2 |

### `apps/web/app/app/tai-san/kha-nang-mua/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| Bạn thử kéo dài thời hạn, tăng tiền trả trước hoặc chọn giá thấp hơn. | Bạn có thể cân nhắc kéo dài thời hạn vay, tăng tiền trả trước hoặc chọn mức giá thấp hơn. | AI/phân tích trung lập, gợi ý chứ không ra lệnh | P1 |
| Khá áp lực | Dòng tiền có thể bị căng | Không phán xét; nêu số liệu | P1 |
| <h1>Khả năng mua & vay</h1> | <h1>Khả năng mua và vay</h1> | “&” → “và” trong tiêu đề | P3 |

### `apps/web/app/app/cai-dat/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| <h1>Cài đặt & dữ liệu</h1> | <h1>Cài đặt và dữ liệu</h1> | “&” → “và” trong tiêu đề | P3 |

### `apps/web/app/app/gia-dinh/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| <h1>Sổ & thành viên</h1> | <h1>Sổ và thành viên</h1> | “&” → “và” trong tiêu đề | P3 |
| Link dùng được một lần, hết hạn sau 3 ngày. Ai có link đều vào được, nên bạn chỉ gửi riêng cho người cần mời. | Đường dẫn mời chỉ dùng được một lần và hết hạn sau 3 ngày. Ai có đường dẫn cũng vào được sổ, vì vậy chỉ gửi riêng cho người bạn muốn mời. | Tránh từ mượn “link” | P2 |
| >Tạo link mời< | >Tạo đường dẫn mời< | Tránh từ mượn “link” | P2 |
| >Link chỉ hiện một lần:< | >Đường dẫn chỉ hiện một lần:< | Tránh từ mượn “link” | P2 |

### `apps/web/app/app/dang-nhap/page.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| <h1>Nhập mã xác nhận</h1> | <h1>Nhập mã xác thực</h1> | Glossary: mã xác thực | P2 |

### `apps/web/app/app/thu-chi/doi-soat.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| `Đã ghi bút toán điều chỉnh ${ | `Đã ghi khoản điều chỉnh số dư ${ | Glossary: khoản điều chỉnh số dư | P1 |
| Vioi so với sổ, cho xem các giao dịch từ lần đối soát trước, và chỉ ghi bút toán điều chỉnh khi bạn chọn. | Vioi so sánh với số dư trong sổ, liệt kê các giao dịch kể từ lần đối chiếu gần nhất và chỉ ghi khoản điều chỉnh số dư khi bạn chọn. | Glossary: đối chiếu, khoản điều chỉnh số dư | P1 |
| >Lần đối soát trước< | >Các lần đối chiếu trước< | Glossary: lần đối chiếu | P2 |

### `apps/web/app/app/thu-chi/giao-dich.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| >Chi theo nhóm< | >Chi theo danh mục< | Glossary: Danh mục | P1 |
| nhóm khác ở Báo cáo. ` : ''}Bấm một nhóm để lọc danh sách. | danh mục khác ở Báo cáo. ` : ''}Bấm một danh mục để lọc danh sách. | Glossary: Danh mục | P1 |
| `Bỏ lọc nhóm ${catName}` | `Bỏ lọc danh mục ${catName}` | Glossary: Danh mục | P1 |

### `apps/web/app/layout.tsx`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| description: 'Hiểu tiền, vui sống.' | description: 'Vioi là ứng dụng quản lý tài chính cá nhân và gia đình cho người Việt. Hiểu tiền, vui sống.' | SEO: mô tả mặc định chỉ có khẩu hiệu, thêm định vị sản phẩm | P2 |

### `apps/web/test/format.test.ts`

| Trước | Sau | Lý do | Mức |
|---|---|---|---|
| /hơi nhanh/ | /quá nhanh/ | Test theo câu lỗi 429 mới (cùng độ chặt) | P3 |

## 3. API, email, nội dung (apps/api, content)

| File:dòng | Trước | Sau | Lý do | Mức |
|---|---|---|---|---|
| email/templates.ts (codeBlocks, otp/admin-otp/recovery) | "Mã đăng nhập Vioi của bạn là:" + "...cứ bỏ qua thư; tài khoản của bạn vẫn an toàn." + note "Vioi không bao giờ hỏi mã này qua điện thoại hay tin nhắn..." | "Chào bạn," / "Đây là mã xác thực để đăng nhập vào Vioi." / [mã] / "Mã có hiệu lực trong N phút và chỉ dùng được một lần." (N lấy từ biến) / "Không chia sẻ mã này với bất kỳ ai. Nếu bạn không yêu cầu đăng nhập, bạn có thể bỏ qua email này." / ký "Vioi / Hiểu tiền, vui sống." Admin và khôi phục cùng khuôn, câu "bỏ qua" đổi theo ngữ cảnh | Theo brief; bỏ câu cam đoan "tài khoản vẫn an toàn" | P2 |
| email/templates.ts welcome | "từ từ làm quen với những tiện ích khác theo cách phù hợp với mình nhé" | "làm quen dần với các tính năng khác theo cách phù hợp với bạn." | Tránh "mình", "nhé" | P3 |
| email/templates.ts recurring-bill | subject "Nhắc nhẹ: sắp đến kỳ khoản định kỳ"; preheader/heading/nút "khoản định kỳ", "đến kỳ" | "Sắp đến hạn một khoản thanh toán định kỳ", "khoản thanh toán định kỳ", "đến hạn", nút "Xem khoản thanh toán định kỳ" | Câu gượng, glossary: khoản thanh toán định kỳ | P2 |
| routes/fx.ts:23 | tên tài khoản hệ thống mới "Điều chỉnh đối soát VND" | "Điều chỉnh số dư VND" | Glossary: Adjustment = Điều chỉnh số dư | P2 |
| routes/fx.ts:205 | memo "Điều chỉnh đối soát" | "Điều chỉnh số dư" | như trên (memo hiện trên danh sách giao dịch) | P2 |
| routes/money.ts:71 | memo "Đảo bút toán" | "Hủy giao dịch" | Glossary: Reversal = Hủy giao dịch; "bút toán" chỉ dùng cho admin | P2 |
| content/jobs.json (salary x3, benefits x6) | "Thoả thuận", "thoả thuận" | "Thỏa thuận", "thỏa thuận" | Chính tả | P3 |
| content/articles.json (article-08, article-28) | "hàng tháng" | "hằng tháng" | Chính tả | P3 |
| content/email-templates.json otp | subject "Mã xác thực của bạn", body "Bạn vui lòng nhập mã..." | subject "Mã đăng nhập Vioi của bạn", body theo brief | Khớp mẫu thật | P3 |
| content/email-templates.json group-invite | "nhóm chi tiêu" | "nhóm chia tiền" | Khớp tên tính năng | P3 |
| content/welcome-email.html | cùng câu welcome như trên (bản HTML còn thiếu "hôm nay") | đồng bộ với templates.ts | Nhất quán | P3 |

Không đổi: mã lỗi, status, route, schema, AI_FREE_MONTHLY/AI_PLUS_MONTHLY, model, schema JSON AI, migration.

## 4. iOS, Android, metadata cửa hàng

Số dòng theo file hiện tại; diff đầy đủ xem `git diff -- apps/ios apps/android` (bản trích: `.../scratchpad/mobile-diff.txt`).

| File | Trước | Sau | Lý do | Mức |
|---|---|---|---|---|
| Views/DeleteAccountView.swift (nhiều dòng) | xoá, huỷ | xóa, hủy | Chính tả quy chuẩn | P1 |
| DeleteAccountView: hộp xác nhận | nút "Xoá vĩnh viễn", nội dung "Không hoàn tác được." | nút "Xóa tài khoản", nội dung "Dữ liệu bị xóa không thể khôi phục." | Nút nêu đúng hành động, nội dung nêu hậu quả | P1 |
| DeleteAccountView: chân trang | "bạn cần vừa đăng nhập trong vòng 30 phút gần đây" | "bạn cần đăng nhập trong vòng 30 phút gần đây. Nếu đã lâu hơn, hãy đăng xuất rồi đăng nhập lại." | Câu gượng, thiếu việc nên làm | P2 |
| DeleteAccountView: lỗi | "Chưa xoá được. Bạn thử lại sau nhé." | "Chưa xóa được tài khoản. Hãy thử lại sau." | Chính tả, bỏ "nhé" | P2 |
| MainTabs.swift ~83, 95, 96, 103 | Khoá bằng, Xoá tài khoản, xoá vĩnh viễn, "Không hoàn tác được." | Khóa bằng, Xóa tài khoản, "Dữ liệu bị xóa không thể khôi phục.", "xóa chúng khỏi máy này" | Chính tả, hậu quả | P1 |
| MainTabs.swift ~110 | Hộp "Đăng xuất khỏi Vioi trên máy này?" không có nội dung | Thêm nội dung khi còn giao dịch chưa gửi: "Còn N giao dịch chưa gửi sẽ bị xóa khỏi máy này." | Hộp xác nhận nêu hậu quả thật (khớp logic `signOutLocally`) | P1 |
| App/VioiApp.swift:53 | Vioi đang khoá | Vioi đang khóa | Chính tả | P1 |
| Core/BiometricLock.swift:18 | "Mở khoá Vioi" | "Mở khóa Vioi" | Chính tả (chữ hiện trong hộp Face ID) | P1 |
| Info.plist:35, project.yml:46 | "mở khoá ứng dụng" | "mở khóa ứng dụng" | Chính tả (NSFaceIDUsageDescription) | P1 |
| Views/MoneyView.swift:121 | Huỷ | Hủy | Chính tả | P1 |
| MoneyView: gợi ý danh mục | "AI đoán là X. Bạn kiểm tra lại giúp nhé." / "Vioi chọn X." | "AI gợi ý danh mục X. Hãy kiểm tra lại." / "Vioi gợi ý X." | Thuật ngữ "gợi ý", AI chỉ gợi ý, bỏ "nhé" | P2 |
| MoneyView: nhãn và trạng thái trống | Picker "Từ"; "Tạo ví và danh mục chi trên vioi.app trước nhé." | "Từ ví"; "Hãy tạo ví và danh mục chi trên vioi.app trước." | Rõ nghĩa, bỏ "nhé" | P3 |
| Views/PlusView.swift:90 | "được gia hạn tự động... Bạn huỷ bất cứ lúc nào" | "tự động gia hạn... Bạn có thể hủy bất cứ lúc nào" | Chính tả, tự nhiên hơn | P1 |
| PlusView:20-21 | "giữ sổ của bạn không quảng cáo, không bán dữ liệu"; "vẫn miễn phí như cũ" | "tiếp tục không quảng cáo và không bán dữ liệu của bạn"; "vẫn miễn phí" | "như cũ" sai khi app chưa phát hành; câu gượng | P2 |
| PlusView:85 | "Khôi phục giao dịch" | "Khôi phục giao dịch mua" | Đúng thuật ngữ Apple, tránh nhầm với giao dịch thu chi | P2 |
| Core/Store.swift | "Apple chưa xác minh được giao dịch này."; "hỏi Vioi qua trang hỗ trợ"; "Gói này được mua cho tài khoản khác."; "Bạn thử lại sau nhé" | Thêm việc nên làm ("Hãy thử lại sau", "đăng nhập tài khoản đó", "liên hệ hỗ trợ tại vioi.app/support") | Lỗi: nguyên nhân + việc nên làm | P2 |
| Core/APIClient.swift (bảng lỗi) | "Vai trò của bạn... chưa có quyền làm việc này", "Tài khoản chọn chưa phù hợp...", "Không tìm thấy mục liên kết...", "Chưa kết nối... Vioi sẽ tự gửi lại khi có mạng" (hiện cả khi đăng nhập/xóa tài khoản, nơi không có gửi lại), "xoá", nhiều "nhé" | Viết lại 14 câu theo mẫu "nguyên nhân + Hãy ...": quyền ("Bạn chưa có quyền thực hiện thao tác này trong sổ này."), ví/danh mục, tải lại, kiểm tra mạng và thử lại, hết hạn phiên, "xóa" | Lỗi rõ việc cần làm; bỏ câu hứa tự gửi sai ngữ cảnh | P1 |
| App/AppModel.swift:69,72 | "Kiểm tra mạng rồi thử lại nhé." / "Bạn thử lại sau ít phút nhé." | "Hãy kiểm tra mạng và thử lại." / "Hãy thử lại sau ít phút." | Nhất quán với bảng lỗi | P3 |
| Views/Load.swift:35 | Lỗi không có mô tả thì hiện trống | Dự phòng "Vioi đang gặp sự cố. Hãy thử lại sau ít phút." | Màn lỗi không được trống chữ | P2 |
| Views/FeatureViews.swift:16 | "xem gợi ý chuyển khoản ... Bản trên điện thoại sẽ có ở bản cập nhật sau." | "xem cách thanh toán đơn giản nhất ... Phần này trên iPhone sắp có." | Glossary ("Suggested transfers"), nhãn "sắp có", không hứa lịch | P2 |
| FeatureViews:74-75, 80, 82; OverviewView:31 | "Nợ"; "Tổng quá lớn để tính chính xác."; "Chưa định giá" | "Các khoản nợ"; "Tổng quá lớn nên chưa tính được."; "Chưa có giá trị" | Glossary và quy tắc giá trị chưa có | P2 |
| Intents/AddExpenseIntent.swift:24-25 | "Bạn mở Vioi và đăng nhập trước nhé."; "Bạn ghi một khoản chi... trước, ..." | "Hãy mở Vioi và đăng nhập trước."; "Hãy ghi một khoản chi trong Vioi trước, ..." | Bỏ "nhé", rõ việc cần làm | P3 |
| fastlane/metadata/vi/description.txt | "Xem lại theo nhóm, đặt ngân sách theo tháng"; "Lịch trả nợ chi tiết từng tháng"; "Chia khoản chi chung ... Hiện mã VietQR"; "Khoá ứng dụng" | Chỉ mô tả cái app iPhone có thật: xem chi tiêu theo danh mục, xem ngân sách/mục tiêu (tạo trên vioi.app), xem khoản vay với lãi suất và thời hạn, xem nhóm chia tiền (thêm khoản chi trên vioi.app, phần iPhone sắp có), "Khóa ứng dụng", thêm "Xóa tài khoản ngay trong ứng dụng" | Metadata phải khớp tính năng đã có: app iPhone không có đặt ngân sách, lịch trả nợ, VietQR | P0 |
| fastlane/metadata/en-US/description.txt | Cùng các câu sai sự thật bằng tiếng Anh (set monthly budgets, repayment schedule, VietQR) | Sửa tương ứng, vẫn tiếng Anh | en-US chỉ sửa vì sai sự thật | P0 |
| fastlane/metadata/review_information/notes.txt | "...or sell anything in the app." | "The only in-app purchase is the optional Vioi Plus subscription (Apple in-app purchase)." | Gói Plus nằm trong bản gửi duyệt, câu cũ sai và có thể bị reviewer vặn | P1 |
| android/.../vi-VN/full_description.txt | "theo nhóm"; "Khoá"; "xoá" | "theo danh mục"; "Khóa"; "xóa" | Chính tả, thuật ngữ (xem mục 3 về nội dung) | P2 |

Đã kiểm, giữ nguyên: nhãn tab (Tổng quan, Thu chi, Chia tiền, Kế hoạch, Tài sản; dài nhất 9 ký tự, vừa 5 tab trên SE 320pt; thứ tự khớp `MOBILE_TABS` web), `Vioi.storekit` (tên, mô tả, giá, product ID), tên/phụ đề/từ khóa/ghi chú phát hành vi, `values/strings.xml`, SignInView, "Hiểu tiền, vui sống.", dữ liệu mẫu DemoServer.

## Đợt 2 (01/12/2026): áp quyết định của chủ dự án, mục A

| Nơi | Trước | Sau | Lý do | Mức |
|---|---|---|---|---|
| `(site)/pricing/page.tsx` thẻ Plus | Nhãn "Chưa mở đăng ký"; "Plus mở đăng ký cùng ứng dụng iPhone" | Bỏ nhãn; "Đăng ký trong ứng dụng Vioi trên iPhone, thanh toán qua Apple." | A1. Không thêm nút web vì chỉ mua được bằng StoreKit trong app iOS | P0 |
| pricing: lede, h2, metadata | "…Plus mở đăng ký cùng ứng dụng iPhone"; h2 nói Plus chưa mở | "Vioi Plus đăng ký trong ứng dụng Vioi trên iPhone"; "Bốn gói: Miễn phí và Plus dùng được ngay, Pro và Gia đình sắp có" | A1 | P0 |
| `apps/api/src/routes/site.ts` | `CONSENT_VERSION = '2026-11'` | `'2026-12'` | A3: văn bản đồng ý đổi chữ | P1 |
| `(site)/terms/page.tsx` | "Cập nhật ngày 30/11/2026"; "29.000đ", "249.000đ", "49.000đ"; "chưa được bán" | "01/12/2026"; "29.000 ₫", "249.000 ₫", "49.000 ₫"; "chưa mở đăng ký" | A4 | P1 |
| `apps/web/lib/site.ts` | `LEGAL_VERSIONS.terms = '2026-11-30.2'` | `'2026-12-01.1'` | A4: điều khoản có ngày hiệu lực mới | P1 |
| `content/email-templates.json`, `content/articles.json` | (không có ghi chú) | Trường `note`: "Bản nháp: mô tả tính năng chưa ra mắt. Chỉ dùng khi tính năng đã có trong bản phát hành; không gửi hoặc đăng trước đó." | A7 | P1 |
| `apps/api/src/email/templates.ts` settlement | "Một khoản chia tiền đã được tất toán"; "Khoản chia tiền đã tất toán"; "đã được tất toán vào…" | "…đã được thanh toán xong"; "Khoản chia tiền đã thanh toán xong"; "đã được thanh toán xong vào…" | A11, glossary | P2 |
| `apps/api/src/email/fixtures.ts` support-reply | bấm “Tất toán” | bấm “Ghi nhận đã trả” (nhãn nút thật trên web) | A11 | P2 |
| templates.ts email mã (OTP, đăng nhập) | Dòng cuối thân thư "Vioi / Hiểu tiền, vui sống." | Bỏ; chân thư vẫn có khẩu hiệu | A12 | P3 |
| Google Play vi-VN, en-US (`full_description`, `short_description`) | Liệt kê ghi thu chi, ngân sách, VietQR, khóa vân tay, xuất dữ liệu… | Bản Android mới có màn hình chào mừng; tính năng khác ghi "Sắp ra mắt trên Android"; mô tả ngắn "Bản Android đang được hoàn thiện" | A8 | P0 |
