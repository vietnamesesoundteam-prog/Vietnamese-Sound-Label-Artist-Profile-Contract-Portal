import React from 'react';
import {
  calculatePackageAmount,
  PACKAGES,
  type PortalFormState,
  type PublicConfig,
} from '../data/contractData';

interface LegalContractDocumentProps {
  data: PortalFormState;
  config: PublicConfig;
  docRef?: React.RefObject<HTMLDivElement | null>;
}

function chk(selected: string | string[] | undefined, option: string): string {
  const arr = Array.isArray(selected) ? selected : selected ? [selected] : [];
  return arr.includes(option) ? '☒' : '☐';
}

function field(val: string | number | undefined | null, fallback = '………'): string {
  const text = String(val ?? '').trim();
  return text || fallback;
}

export const LegalContractDocument: React.FC<LegalContractDocumentProps> = ({
  data,
  config,
  docRef,
}) => {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());

  const pkg = data.pkg || 'basic';
  const pkgName = PACKAGES[pkg].name;
  const amount = calculatePackageAmount(pkg, data.mo);
  const showPlus = pkg === 'plus' || pkg === 'sig';
  const showSig = pkg === 'sig';
  const contractNo = data.code || `${config.codePrefix}-1/HĐHT-VSL`;

  return (
    <div ref={docRef} id="vsl-contract-doc" className="vsl-legal-doc w-[680px] mx-auto">
      <h1>HỢP ĐỒNG HỢP TÁC CUNG CẤP DỊCH VỤ ARTIST PROFILE</h1>
      <p style={{ textAlign: 'center' }}>
        <em>(Số: {contractNo})</em>
      </p>
      <p>
        Hợp đồng này được lập và ký ngày {dd} tháng {mm} năm {yyyy}, giữa các bên sau:
      </p>

      <h2>THÔNG TIN CÁC BÊN</h2>
      <h3>BÊN A – BÊN CUNG CẤP DỊCH VỤ</h3>
      <table>
        <colgroup>
          <col style={{ width: '43%' }} />
          <col style={{ width: '56%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Thông tin</th>
            <th>Nội dung</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Tên thương hiệu</td>
            <td>Vietnamese Sound Label</td>
          </tr>
          <tr>
            <td>Người đại diện theo pháp luật</td>
            <td>Nguyễn Minh Huy</td>
          </tr>
          <tr>
            <td>Địa chỉ</td>
            <td>Toà Carillon 7, 33 Lương Minh Nguyệt, phường Phú Thạnh, TP. Hồ Chí Minh</td>
          </tr>
          <tr>
            <td>Email liên hệ</td>
            <td>nmhuy.pharma@gmail.com hoặc vietnamesesoundteam@gmail.com</td>
          </tr>
          <tr>
            <td>Tài khoản nhận thanh toán</td>
            <td>
              {field(config.bankNo, '[Số tài khoản]')} – {field(config.bankName, '[Ngân hàng]')} –{' '}
              {field(config.bankOwner, '[Chủ tài khoản]')}
            </td>
          </tr>
        </tbody>
      </table>

      <h3>BÊN B – NGHỆ SĨ / ĐƠN VỊ ĐĂNG KÝ</h3>
      <p>
        <em>
          Thông tin lấy từ Biểu mẫu Đăng ký thông tin nghệ sĩ, khai báo một lần và áp dụng cho các
          lần sau.
        </em>
      </p>
      <table>
        <colgroup>
          <col style={{ width: '43%' }} />
          <col style={{ width: '56%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Thông tin</th>
            <th>Nội dung</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Họ và tên thật</td>
            <td>{field(data.fullName)}</td>
          </tr>
          <tr>
            <td>Nghệ danh (Artist Name)</td>
            <td>{field(data.artist)}</td>
          </tr>
          <tr>
            <td>Địa chỉ thường trú</td>
            <td>{field(data.addr)}</td>
          </tr>
          <tr>
            <td>Số điện thoại/Zalo</td>
            <td>{field(data.phone)}</td>
          </tr>
          <tr>
            <td>Email</td>
            <td>{field(data.email)}</td>
          </tr>
          <tr>
            <td>Tư cách đăng ký</td>
            <td>
              {chk(data.role, 'Nghệ sĩ cá nhân')} Nghệ sĩ cá nhân{' '}
              {chk(data.role, 'Đại diện nghệ sĩ')} Đại diện nghệ sĩ {chk(data.role, 'Quản lý')}{' '}
              Quản lý {chk(data.role, 'Label')} Label
            </td>
          </tr>
          <tr>
            <td>Hình thức hoạt động</td>
            <td>
              {chk(data.affil, 'Độc lập')} Độc lập {chk(data.affil, 'Trực thuộc đơn vị quản lý/label')}{' '}
              Trực thuộc đơn vị quản lý/label: {field(data.affilName)}
            </td>
          </tr>
          <tr>
            <td>Trang Artist Profile/website riêng</td>
            <td>
              {chk(data.site, 'Có')} Đã có: {field(data.siteUrl)} {chk(data.site, 'Chưa')} Chưa có
            </td>
          </tr>
          <tr>
            <td>Biết đến dịch vụ qua</td>
            <td>
              {chk(data.src, 'Facebook')} Facebook {chk(data.src, 'TikTok')} TikTok{' '}
              {chk(data.src, 'Bạn bè')} Bạn bè {chk(data.src, 'Khác')} Khác:{' '}
              {field(data.srcOther)}
            </td>
          </tr>
        </tbody>
      </table>

      <p>
        Bên A và Bên B sau đây gọi riêng là “Bên” và gọi chung là “Hai Bên”. Hai Bên thống nhất ký
        kết Hợp đồng Hợp tác Cung cấp Dịch vụ Artist Profile (“Hợp đồng”) với các điều khoản sau:
      </p>

      <h2>ĐIỀU 1: MỤC ĐÍCH VÀ PHẠM VI HỢP TÁC</h2>
      <p>
        1.1. Bên A cung cấp và Bên B sử dụng dịch vụ thiết lập, thiết kế và duy trì trang hồ sơ nghệ
        sĩ trực tuyến (Artist Profile) trên hệ thống DaraNox, theo gói dịch vụ quy định tại Điều 2.
      </p>
      <p>
        1.2. Hợp đồng này là văn bản gốc (Master Agreement). Thông tin đăng ký của Bên B chỉ khai báo
        một lần và áp dụng cho các lần sử dụng, nâng cấp, gia hạn sau đó. Mỗi lần thiết lập hoặc
        thay đổi hồ sơ, Bên B xác nhận Phiếu Yêu cầu Thiết lập Hồ sơ (Phụ lục 02) và Thông tin
        Liên kết Âm nhạc và Nền tảng (Phụ lục 03) qua trang đăng ký của Bên A, Google Forms hoặc
        email nội bộ. Các Phụ lục là phần không thể tách rời của Hợp đồng.
      </p>
      <p>
        1.3. Số hợp đồng là mã để Bên B đăng nhập và quản lý yêu cầu trên trang đăng ký của Bên A.
        Bên B có trách nhiệm bảo mật mã này.
      </p>

      <h2>ĐIỀU 2: GÓI DỊCH VỤ, GIÁ VÀ THANH TOÁN</h2>
      <p>
        2.1. <strong>Gói dịch vụ.</strong> Bên B chọn một trong các gói dưới đây; phạm vi tính năng
        chi tiết của từng gói nêu tại Phụ lục 01.
      </p>
      <table>
        <colgroup>
          <col style={{ width: '17%' }} />
          <col style={{ width: '23%' }} />
          <col style={{ width: '31%' }} />
          <col style={{ width: '27%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lựa chọn</th>
            <th>Gói dịch vụ</th>
            <th>Định hướng</th>
            <th>Giá niêm yết</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{pkg === 'basic' ? '☒' : '☐'}</td>
            <td>Artist Basic</td>
            <td>Cá nhân hóa cơ bản</td>
            <td>49.000 VNĐ/tháng</td>
          </tr>
          <tr>
            <td>{pkg === 'plus' ? '☒' : '☐'}</td>
            <td>Artist Plus</td>
            <td>Cá nhân hóa nâng cao</td>
            <td>99.000 VNĐ/tháng</td>
          </tr>
          <tr>
            <td>{pkg === 'sig' ? '☒' : '☐'}</td>
            <td>Artist Signature</td>
            <td>Thiết kế riêng</td>
            <td>199.000 VNĐ/tháng</td>
          </tr>
        </tbody>
      </table>

      <p>
        2.2. <strong>Giá áp dụng.</strong> Số tiền Bên B thanh toán là giá niêm yết nêu trên hoặc
        giá ưu đãi, tùy thuộc vào việc tại thời điểm đăng ký Bên A có đang áp dụng chương trình
        khuyến mãi hay không. Nội dung, điều kiện và thời hạn của chương trình khuyến mãi (nếu có)
        do Bên A công bố trên trang đăng ký; thời hạn đăng ký và số tiền thanh toán được xác nhận
        tại Phụ lục 02 trước khi Bên B thanh toán.
      </p>
      <p>
        2.3. <strong>Thanh toán.</strong> Bên B thanh toán trước bằng chuyển khoản vào tài khoản của
        Bên A, nội dung chuyển khoản ghi số hợp đồng. Giá dịch vụ{' '}
        {field(config.vat, '[đã / chưa]')} bao gồm thuế giá trị gia tăng (nếu có). Bên A thiết lập
        hồ sơ sau khi nhận đủ thanh toán; thời hạn sử dụng tính từ ngày hồ sơ được kích hoạt.
      </p>
      <p>
        2.4. <strong>Hoàn phí.</strong> Phí đã thanh toán không được hoàn lại, trừ trường hợp Bên A
        không thể cung cấp dịch vụ do lỗi của Bên A; khi đó Bên A hoàn lại phần phí tương ứng với
        thời gian chưa sử dụng.
      </p>
      <p>
        2.5. <strong>Nâng cấp, đổi gói.</strong> Thực hiện qua Phụ lục 02; khoản chênh lệch (nếu có)
        do Hai Bên xác nhận bằng văn bản hoặc email trước khi thực hiện.
      </p>

      <h2>ĐIỀU 3: THIẾT LẬP VÀ BÀN GIAO TRANG HỒ SƠ</h2>
      <p>
        3.1. <strong>Tiến độ thực hiện.</strong>
      </p>
      <table>
        <colgroup>
          <col style={{ width: '10%' }} />
          <col style={{ width: '52%' }} />
          <col style={{ width: '37%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Bước</th>
            <th>Nội dung</th>
            <th>Thời hạn</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1</td>
            <td>
              Bên B hoàn tất Phụ lục 02, Phụ lục 03, cung cấp tư liệu (ảnh đại diện, ảnh bìa, ảnh
              nền, nội dung Biography...) và thanh toán
            </td>
            <td>–</td>
          </tr>
          <tr>
            <td>2</td>
            <td>Bên A thiết lập trang hồ sơ và gửi bản xem trước qua Email/Zalo</td>
            <td>05 ngày làm việc kể từ khi nhận đủ thanh toán và tư liệu</td>
          </tr>
          <tr>
            <td>3</td>
            <td>Bên B xác nhận hoặc yêu cầu chỉnh sửa</td>
            <td>03 ngày làm việc kể từ khi nhận bản xem trước</td>
          </tr>
          <tr>
            <td>4</td>
            <td>Bên A chỉnh sửa (nếu có) và kích hoạt trang hồ sơ</td>
            <td>Theo Mục 3.2</td>
          </tr>
        </tbody>
      </table>

      <p>
        3.2. <strong>Chỉnh sửa.</strong> Số lần chỉnh sửa miễn phí: Artist Basic 01 lần; Artist Plus
        02 lần; Artist Signature theo thỏa thuận. Quá thời hạn phản hồi, bản xem trước được xem là
        đã chấp thuận và Bên A tiến hành kích hoạt.
      </p>
      <p>
        3.3. <strong>Chậm tiến độ.</strong> Nếu Bên B chậm cung cấp tư liệu hoặc phản hồi, thời hạn
        thực hiện của Bên A được lùi tương ứng.
      </p>
      <p>
        3.4. <strong>Gói Artist Signature.</strong> Concept, bố cục, tiến độ, chi phí phát sinh (nếu
        có) và tên miền riêng được Hai Bên thống nhất bằng văn bản hoặc email trước khi triển khai.
      </p>
      <p>
        3.5. <strong>Điều chỉnh kỹ thuật.</strong> Bên A có quyền điều chỉnh kỹ thuật để phù hợp với
        hệ thống DaraNox, với điều kiện không làm giảm tính năng của gói Bên B đã chọn.
      </p>

      <h2>ĐIỀU 4: CAM KẾT CỦA BÊN B</h2>
      <p>Bên B cam kết và chịu trách nhiệm pháp lý về các nội dung sau:</p>
      <p>
        4.1. <strong>Thông tin đăng ký.</strong> Chính xác, đầy đủ và được cập nhật khi có thay đổi.
        Trường hợp đăng ký với tư cách Đại diện nghệ sĩ, Quản lý hoặc Label, Bên B đã được nghệ sĩ
        ủy quyền hợp pháp; người ký Hợp đồng chịu trách nhiệm pháp lý đối với toàn bộ nội dung trên
        trang hồ sơ, kể cả sản phẩm có nhiều người tham gia.
      </p>
      <p>
        4.2. <strong>Quyền sở hữu nội dung.</strong> Bên B sở hữu hợp pháp hoặc được cấp phép hợp lệ
        đối với toàn bộ ảnh, video, âm thanh, văn bản, logo, hình nền, phông chữ cung cấp cho Bên
        A. Bên B KHÔNG sử dụng sample, loop, beat, hình ảnh, phông chữ tải lậu hoặc chưa có hợp
        đồng mua bán/cấp phép thương mại hợp lệ.
      </p>
      <p>
        4.3. <strong>Tính chính chủ.</strong> Sản phẩm âm nhạc, tài khoản và đường dẫn nền tảng hiển
        thị là của Bên B hoặc của nghệ sĩ được đại diện; Bên B không mạo danh nghệ sĩ hay thương
        hiệu khác.
      </p>
      <p>
        4.4. <strong>Nội dung hợp pháp.</strong> Không vi phạm pháp luật Việt Nam và thuần phong mỹ
        tục, không xâm phạm quyền của bên thứ ba, không chứa đường dẫn độc hại hoặc có dấu hiệu lừa
        đảo.
      </p>
      <p>
        4.5. <strong>Chứng từ.</strong> Cung cấp tệp dự án, hợp đồng mua Beat, giấy ủy quyền, giấy
        phép hình ảnh/phông chữ... khi Bên A yêu cầu, để giải trình với nền tảng, đối tác hoặc cơ
        quan có thẩm quyền.
      </p>
      <p>
        4.6. <strong>Bảo mật tài khoản.</strong> Giữ bí mật mã hợp đồng, thông tin đăng nhập và
        chịu trách nhiệm đối với mọi thao tác thực hiện bằng thông tin đó.
      </p>

      <h2>ĐIỀU 5: QUYỀN VÀ NGHĨA VỤ CỦA BÊN A</h2>
      <p>
        5.1. <strong>Cung cấp dịch vụ.</strong> Cung cấp đúng gói đã chọn và duy trì trang hồ sơ hoạt
        động trong thời hạn đã thanh toán; thông báo trước nếu việc bảo trì, nâng cấp hệ thống ảnh
        hưởng đáng kể đến khả năng truy cập.
      </p>
      <p>
        5.2. <strong>Hỗ trợ.</strong> Hỗ trợ kỹ thuật qua email vietnamesesoundteam@gmail.com{' '}
        {config.zalo ? `(${config.zalo}) ` : ''}trong giờ làm việc.
      </p>
      <p>
        5.3. <strong>Bảo mật.</strong> Bảo mật thông tin của Bên B theo Điều 7.
      </p>
      <p>
        5.4. <strong>Kiểm soát nội dung.</strong> Có quyền từ chối, chỉnh sửa, ẩn hoặc gỡ nội dung
        vi phạm hoặc có nguy cơ vi phạm các cam kết tại Điều 4.
      </p>

      <h2>ĐIỀU 6: XỬ LÝ VI PHẠM VÀ BỒI THƯỜNG THIỆT HẠI</h2>
      <p>
        Nhằm bảo vệ hệ thống DaraNox, Bên A và các nghệ sĩ khác trước rủi ro từ khiếu nại bản quyền
        và hệ thống kiểm duyệt của nền tảng, Hai Bên thống nhất:
      </p>
      <p>
        6.1. <strong>Quyền đơn phương xử lý.</strong> Khi nhận được khiếu nại của bên thứ ba, cảnh
        báo từ nền tảng hoặc cơ quan có thẩm quyền, hoặc phát hiện Bên B gian dối hay vi phạm Điều 4,
        Bên A có toàn quyền ngay lập tức ẩn hoặc gỡ bỏ nội dung liên quan, hoặc tạm ngưng toàn bộ
        trang hồ sơ mà không cần thông báo trước. Bên A thông báo cho Bên B ngay sau khi xử lý.
      </p>
      <p>
        6.2. <strong>Bồi thường.</strong> Bên B chịu 100% trách nhiệm đối với rủi ro do nội dung của
        mình gây ra. Số tiền bồi thường cho Bên A được xác định như sau:
      </p>
      <table>
        <colgroup>
          <col style={{ width: '38%' }} />
          <col style={{ width: '61%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Khoản</th>
            <th>Nội dung</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Phạt vi phạm hợp đồng</td>
            <td>{field(config.penalty, '[...... VNĐ]')} cho mỗi nội dung vi phạm</td>
          </tr>
          <tr>
            <td>(+) Thiệt hại trực tiếp</td>
            <td>Chi phí xử lý khiếu nại, phí luật sư, chi phí gỡ bỏ và khôi phục hệ thống</td>
          </tr>
          <tr>
            <td>(+) Thiệt hại liên đới</td>
            <td>
              Khoản Bên A phải đền bù cho bên thứ ba hoặc các nghệ sĩ khác trong hệ thống bị ảnh
              hưởng (khóa tài khoản, tên miền, dịch vụ) do lỗi của Bên B
            </td>
          </tr>
          <tr>
            <td>(−) Đối trừ</td>
            <td>
              Phí dịch vụ Bên B đã thanh toán nhưng chưa sử dụng được đối trừ vào khoản bồi thường
            </td>
          </tr>
        </tbody>
      </table>

      <p>
        6.3. <strong>Mất liên lạc (Ghosting).</strong> Khi xảy ra sự cố dẫn đến tranh chấp, nếu Bên
        A đã gửi thông báo qua Email và Số điện thoại/Zalo Bên B đã đăng ký mà Bên B không phản hồi
        trong vòng 48 giờ, Bên A có toàn quyền:
      </p>
      <ul>
        <li>Tạm ngưng hoặc gỡ bỏ trang hồ sơ của Bên B;</li>
        <li>Chấm dứt Hợp đồng và đối trừ phí chưa sử dụng để cấn trừ thiệt hại;</li>
        <li>
          Ghi nhận vi phạm vào hồ sơ nội bộ và từ chối cung cấp dịch vụ cho Bên B trong tương lai.
        </li>
      </ul>
      <p>
        Trong vòng 07 ngày kể từ ngày gửi thông báo, nếu Bên B tiếp tục không liên lạc để phối hợp
        khắc phục hậu quả, Bên A có quyền khởi kiện tại Tòa án Nhân dân có thẩm quyền và/hoặc trình
        báo cơ quan chức năng nếu hành vi của Bên B có dấu hiệu vi phạm pháp luật. Chi phí pháp lý
        do Bên B chịu theo quy định của pháp luật.
      </p>
      <p>
        6.4. <strong>Thông báo hợp lệ.</strong> Thông báo gửi qua Email và Số điện thoại/Zalo ghi tại
        phần thông tin Bên B được xem là hợp lệ. Bên B có trách nhiệm cập nhật kịp thời khi thay đổi
        thông tin liên hệ.
      </p>

      <h2>ĐIỀU 7: BẢO MẬT, DỮ LIỆU CÁ NHÂN VÀ SỞ HỮU TRÍ TUỆ</h2>
      <p>
        7.1. <strong>Nội dung của Bên B.</strong> Quyền sở hữu thuộc Bên B. Bên B cấp cho Bên A
        quyền sử dụng không độc quyền, không thu phí, trong thời hạn Hợp đồng, để lưu trữ, hiển thị
        và điều chỉnh kích thước, định dạng nội dung trên trang hồ sơ của Bên B.
      </p>
      <p>
        7.2. <strong>Sản phẩm của Bên A.</strong> Template, mã nguồn, giao diện tiêu chuẩn và hệ
        thống DaraNox thuộc quyền sở hữu của Bên A; Bên B được sử dụng trong thời hạn hiệu lực của
        Hợp đồng. Phạm vi quyền đối với thiết kế riêng của gói Artist Signature do Hai Bên ghi nhận
        tại biên bản bàn giao hoặc văn bản thỏa thuận.
      </p>
      <p>
        7.3. <strong>Dữ liệu cá nhân.</strong> Bên A thu thập và xử lý thông tin cá nhân của Bên B
        (họ tên, nghệ danh, địa chỉ, số điện thoại, email) chỉ để ký kết, thực hiện Hợp đồng và giải
        trình với cơ quan pháp luật, theo Chính sách Quyền riêng tư của Bên A. Bên A không chia sẻ
        thông tin này cho bên thứ ba, trừ nhà cung cấp hạ tầng cần thiết để vận hành dịch vụ hoặc
        theo yêu cầu của cơ quan có thẩm quyền.
      </p>

      <h2>ĐIỀU 8: THỜI HẠN VÀ CHẤM DỨT HỢP ĐỒNG</h2>
      <p>
        8.1. <strong>Hiệu lực.</strong> Hợp đồng có hiệu lực từ ngày ký, không xác định thời hạn,
        cho đến khi một Bên yêu cầu chấm dứt theo Điều này. Thời hạn cung cấp dịch vụ của từng kỳ
        tính theo gói và thời hạn đăng ký Bên B đã chọn. Hết kỳ mà Bên B không gia hạn, Bên A có
        quyền tạm ngưng hiển thị trang hồ sơ và lưu giữ dữ liệu trong 30 ngày để Bên B gia hạn; quá
        thời hạn này, Bên A có quyền xóa dữ liệu.
      </p>
      <p>
        8.2. <strong>Bên B chấm dứt.</strong> Trong điều kiện bình thường (không có tranh chấp hoặc
        vi phạm), Bên B thông báo bằng văn bản hoặc email hợp lệ cho Bên A trước ít nhất 07 ngày.
        Hợp đồng chấm dứt khi Bên A hoàn tất việc gỡ trang hồ sơ và đối soát công nợ.
      </p>
      <p>
        8.3. <strong>Hạn chế chấm dứt.</strong> Bên B không được đơn phương chấm dứt Hợp đồng khi nội
        dung đang bị khiếu nại hoặc Bên A đang xử lý sự cố theo Điều 6. Hợp đồng tiếp tục duy trì
        làm cơ sở pháp lý để giải quyết dứt điểm sự cố.
      </p>
      <p>
        8.4. <strong>Bên A chấm dứt.</strong> Bên A có quyền chấm dứt Hợp đồng khi Bên B vi phạm
        Điều 4 hoặc Điều 6. Nếu Bên A chủ động ngừng cung cấp dịch vụ không do lỗi của Bên B, Bên A
        thông báo trước 30 ngày và hoàn lại phần phí chưa sử dụng.
      </p>

      <h2>ĐIỀU 9: ĐIỀU KHOẢN CHUNG</h2>
      <p>
        9.1. <strong>Luật áp dụng.</strong> Hợp đồng chịu sự điều chỉnh của pháp luật nước Cộng hoà
        xã hội chủ nghĩa Việt Nam.
      </p>
      <p>
        9.2. <strong>Giải quyết tranh chấp.</strong> Hai Bên ưu tiên thương lượng; nếu không thể
        thương lượng, vụ việc được đưa ra Tòa án Nhân dân có thẩm quyền tại TP. Hồ Chí Minh.
      </p>
      <p>
        9.3. <strong>Hình thức hợp đồng.</strong> Hợp đồng được lập thành 02 (hai) bản có giá trị
        pháp lý như nhau, mỗi Bên giữ 01 (một) bản. Hợp đồng và các Phụ lục cũng có thể được giao
        kết, xác nhận bằng phương thức điện tử (xác nhận trên trang đăng ký, email, chữ ký điện tử)
        và có giá trị tương đương bản giấy.
      </p>
      <p>
        9.4. <strong>Văn bản kèm theo.</strong> Phụ lục 01 – Chi tiết các gói dịch vụ; Phụ lục 02 –
        Phiếu Yêu cầu Thiết lập Hồ sơ; Phụ lục 03 – Âm nhạc và các nền tảng liên kết; Điều khoản
        đính kèm và Chính sách Quyền riêng tư của Vietnamese Sound Label.
      </p>

      <table>
        <colgroup>
          <col style={{ width: '50%' }} />
          <col style={{ width: '50%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>ĐẠI DIỆN BÊN A (Ký, ghi rõ họ tên)</th>
            <th>ĐẠI DIỆN BÊN B (Ký, ghi rõ họ tên)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Nguyễn Minh Huy</td>
            <td>
              {field(data.fullName)}
              <br />
              <em className="sgn">
                {data.savedOrderId
                  ? `Đã xác nhận điện tử ngày ${now.toLocaleDateString('vi-VN')}`
                  : ''}
              </em>
            </td>
          </tr>
        </tbody>
      </table>

      <h2 className="pb">PHỤ LỤC 01: CHI TIẾT CÁC GÓI DỊCH VỤ</h2>
      <h3>Artist Basic – Cá nhân hóa cơ bản</h3>
      <p>
        <em>Phù hợp với nghệ sĩ muốn có một trang hồ sơ trực tuyến chuyên nghiệp, nhanh chóng và tiết kiệm.</em>
      </p>
      <ul>
        <li>
          Trang hồ sơ tiêu chuẩn, bio mở rộng, liên kết âm nhạc và mạng xã hội, một số tùy chỉnh giao
          diện;
        </li>
        <li>Sử dụng template có sẵn; chọn một trong các bảng màu định sẵn;</li>
        <li>Ảnh đại diện và ảnh bìa theo kích thước, vị trí cố định;</li>
        <li>Giới thiệu nghệ sĩ (Biography);</li>
        <li>Liên kết mạng xã hội và nền tảng âm nhạc;</li>
        <li>Hiển thị một sản phẩm âm nhạc nổi bật;</li>
        <li>Các mục nội dung theo cấu trúc mặc định;</li>
        <li>Đường dẫn hồ sơ thuộc hệ thống DaraNox.</li>
      </ul>

      <h3>Artist Plus – Cá nhân hóa nâng cao</h3>
      <p>
        <em>Phù hợp với nghệ sĩ muốn xây dựng hình ảnh cá nhân có định hướng và tạo dấu ấn riêng.</em>
      </p>
      <ul>
        <li>Toàn bộ tính năng của Artist Basic;</li>
        <li>Tùy chỉnh màu sắc riêng, không giới hạn trong bảng màu định sẵn;</li>
        <li>Tải ảnh nền riêng hoặc lựa chọn hình nền theo chủ đề;</li>
        <li>Tùy chỉnh vị trí, thứ tự và cách hiển thị các khối nội dung;</li>
        <li>Lựa chọn phong cách trình bày hồ sơ;</li>
        <li>Tùy chỉnh kiểu hiển thị ảnh đại diện, ảnh bìa;</li>
        <li>Hiệu ứng chuyển động và tương tác nâng cao;</li>
        <li>Phân chia nội dung thành các khu vực riêng: Biography, Discography, Achievements...;</li>
        <li>Ưu tiên hiển thị và trình bày sản phẩm âm nhạc;</li>
        <li>Hỗ trợ đường dẫn phụ mang tên nghệ sĩ (nếu hệ thống hỗ trợ).</li>
      </ul>

      <h3>Artist Signature – Thiết kế riêng</h3>
      <p>
        <em>
          Phù hợp với nghệ sĩ đã có định hướng thương hiệu và muốn sở hữu một trang hồ sơ mang bản
          sắc riêng.
        </em>
      </p>
      <ul>
        <li>Toàn bộ tính năng của Artist Plus;</li>
        <li>Thiết kế giao diện riêng theo yêu cầu;</li>
        <li>Xây dựng concept hình ảnh và nhận diện trực quan;</li>
        <li>Bố cục độc quyền, không giới hạn trong các template tiêu chuẩn;</li>
        <li>Thiết kế các hiệu ứng và tương tác riêng;</li>
        <li>Trang nội dung mở rộng theo nhu cầu;</li>
        <li>Hỗ trợ tên miền riêng theo điều kiện triển khai;</li>
        <li>Tư vấn và định hướng trình bày hình ảnh nghệ sĩ.</li>
      </ul>

      <h2 className="pb">PHỤ LỤC 02: PHIẾU YÊU CẦU THIẾT LẬP HỒ SƠ</h2>
      <h3>Thông tin đăng ký dịch vụ</h3>
      <table>
        <colgroup>
          <col style={{ width: '45%' }} />
          <col style={{ width: '54%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Nội dung</th>
            <th>Lựa chọn</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Gói dịch vụ</td>
            <td>
              {chk(pkgName, 'Artist Basic')} Artist Basic {chk(pkgName, 'Artist Plus')} Artist Plus{' '}
              {chk(pkgName, 'Artist Signature')} Artist Signature
            </td>
          </tr>
          <tr>
            <td>Thời hạn đăng ký</td>
            <td>{data.mo || 1} tháng</td>
          </tr>
          <tr>
            <td>Chương trình khuyến mãi áp dụng</td>
            <td>
              {pkg === 'basic' ? '☒' : '☐'} Có:{' '}
              {pkg === 'basic' ? 'Ưu đãi Artist Basic 28.000đ/tháng' : '………'}{' '}
              {pkg !== 'basic' ? '☒' : '☐'} Không
            </td>
          </tr>
          <tr>
            <td>Số tiền thanh toán</td>
            <td>{amount.toLocaleString('vi-VN')} VNĐ</td>
          </tr>
        </tbody>
      </table>

      {pkg === 'basic' && (
        <div>
          <h3>A. Artist Basic – Yêu cầu thiết lập hồ sơ</h3>
          <table>
            <colgroup>
              <col style={{ width: '7%' }} />
              <col style={{ width: '39%' }} />
              <col style={{ width: '52%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>STT</th>
                <th>Nội dung yêu cầu</th>
                <th>Lựa chọn</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1</td>
                <td>Phong cách giao diện</td>
                <td>
                  {chk(data.b_style, 'Minimal – Tối giản')} Minimal – Tối giản{' '}
                  {chk(data.b_style, 'Dark – Tông tối')} Dark – Tông tối{' '}
                  {chk(data.b_style, 'Vintage – Cổ điển')} Vintage – Cổ điển{' '}
                  {chk(data.b_style, 'Modern – Hiện đại')} Modern – Hiện đại{' '}
                  {chk(data.b_style, 'Chưa có lựa chọn cụ thể')} Chưa có lựa chọn cụ thể
                </td>
              </tr>
              <tr>
                <td>2</td>
                <td>Bảng màu</td>
                <td>
                  {chk(data.b_palette, 'Đen – Trắng')} Đen – Trắng{' '}
                  {chk(data.b_palette, 'Đỏ – Đen')} Đỏ – Đen{' '}
                  {chk(data.b_palette, 'Xanh dương')} Xanh dương {chk(data.b_palette, 'Tím')} Tím{' '}
                  {chk(data.b_palette, 'Hồng')} Hồng {chk(data.b_palette, 'Nâu – Be')} Nâu – Be{' '}
                  {chk(data.b_palette, 'Hệ thống tự chọn màu')} Hệ thống tự chọn màu
                </td>
              </tr>
              <tr>
                <td>3</td>
                <td>Hiển thị hình ảnh cá nhân / logo</td>
                <td>
                  {chk(data.b_cover, 'Sử dụng ảnh tôi cung cấp')} Sử dụng ảnh tôi cung cấp{' '}
                  {chk(data.b_cover, 'Không hiển thị hình ảnh')} Không hiển thị hình ảnh
                  {data.coverDriveFiles?.length ? (
                    <div style={{ marginTop: '3px', fontSize: '13px' }}>
                      Tệp đã tải lên Drive: {data.coverDriveFiles.join(', ')}
                    </div>
                  ) : null}
                </td>
              </tr>
              <tr>
                <td>4</td>
                <td>Nội dung đưa lên hồ sơ (chọn nhiều)</td>
                <td>
                  {chk(data.b_content, 'Biography')} Biography{' '}
                  {chk(data.b_content, 'Social Media')} Social Media{' '}
                  {chk(data.b_content, 'Music Platforms')} Music Platforms{' '}
                  {chk(data.b_content, 'Latest Release')} Latest Release{' '}
                  {chk(data.b_content, 'Contact')} Contact
                </td>
              </tr>
              <tr>
                <td>5</td>
                <td>Sản phẩm âm nhạc nổi bật</td>
                <td>
                  {chk(data.b_feat, 'Single')} Single {chk(data.b_feat, 'EP')} EP{' '}
                  {chk(data.b_feat, 'Album')} Album {chk(data.b_feat, 'MV / Music Video')} MV / Music
                  Video {chk(data.b_feat, 'Chưa có')} Chưa có
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {showPlus && (
        <div>
          <h3>B. Artist Plus – Yêu cầu cá nhân hóa nâng cao</h3>
          <table>
            <colgroup>
              <col style={{ width: '7%' }} />
              <col style={{ width: '39%' }} />
              <col style={{ width: '52%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>STT</th>
                <th>Nội dung yêu cầu</th>
                <th>Lựa chọn</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1</td>
                <td>Định hướng hình ảnh tổng thể</td>
                <td>
                  {chk(data.p_style, 'Minimalist')} Minimalist{' '}
                  {chk(data.p_style, 'Underground / Hip-hop')} Underground / Hip-hop{' '}
                  {chk(data.p_style, 'Japanese / Retro')} Japanese / Retro{' '}
                  {chk(data.p_style, 'Cyberpunk / Futuristic')} Cyberpunk / Futuristic{' '}
                  {chk(data.p_style, 'Luxury / Editorial')} Luxury / Editorial{' '}
                  {chk(data.p_style, 'Artistic / Experimental')} Artistic / Experimental{' '}
                  {chk(data.p_style, 'Phong cách riêng')} Phong cách riêng:{' '}
                  {field(data.plusStyleOther)}
                </td>
              </tr>
              <tr>
                <td>2</td>
                <td>Màu sắc chủ đạo</td>
                <td>
                  {chk(data.p_color, 'Tự chọn mã màu HEX')} Tự chọn mã màu HEX: {field(data.hex)}{' '}
                  {chk(data.p_color, 'Chọn từ bảng màu gợi ý')} Chọn từ bảng màu gợi ý{' '}
                  {chk(data.p_color, 'Để Vietnamese Sound Label tư vấn')} Để Vietnamese Sound Label
                  tư vấn
                </td>
              </tr>
              <tr>
                <td>3</td>
                <td>Hình nền riêng</td>
                <td>
                  {chk(data.p_bg, 'Có, tôi sẽ cung cấp hình ảnh')} Có, tôi sẽ cung cấp hình ảnh{' '}
                  {chk(data.p_bg, 'Không, hãy sử dụng hình nền có sẵn')} Không, hãy sử dụng hình nền
                  có sẵn
                </td>
              </tr>
              <tr>
                <td>4</td>
                <td>Cách bố trí nội dung</td>
                <td>
                  {chk(data.p_layout, 'Giữ bố cục tiêu chuẩn')} Giữ bố cục tiêu chuẩn{' '}
                  {chk(data.p_layout, 'Ưu tiên phần âm nhạc')} Ưu tiên phần âm nhạc{' '}
                  {chk(data.p_layout, 'Ưu tiên phần hình ảnh và Biography')} Ưu tiên phần hình ảnh và
                  Biography {chk(data.p_layout, 'Tùy chỉnh thứ tự từng khu vực')} Tùy chỉnh thứ tự
                  từng khu vực
                </td>
              </tr>
              <tr>
                <td>5</td>
                <td>Khu vực bổ sung (chọn nhiều)</td>
                <td>
                  {chk(data.p_areas, 'Discography – Danh sách phát hành')} Discography – Danh sách
                  phát hành {chk(data.p_areas, 'Achievements – Thành tựu')} Achievements – Thành tựu{' '}
                  {chk(data.p_areas, 'Upcoming Events – Sự kiện')} Upcoming Events – Sự kiện{' '}
                  {chk(data.p_areas, 'Gallery – Bộ sưu tập hình ảnh')} Gallery – Bộ sưu tập hình ảnh{' '}
                  {chk(data.p_areas, 'Merchandise – Sản phẩm')} Merchandise – Sản phẩm{' '}
                  {chk(data.p_areas, 'About – Giới thiệu mở rộng')} About – Giới thiệu mở rộng
                </td>
              </tr>
              <tr>
                <td>6</td>
                <td>Mức độ hiệu ứng giao diện</td>
                <td>
                  {chk(data.p_fx, 'Không cần hiệu ứng bổ sung')} Không cần hiệu ứng bổ sung{' '}
                  {chk(data.p_fx, 'Hiệu ứng chuyển động nhẹ')} Hiệu ứng chuyển động nhẹ{' '}
                  {chk(data.p_fx, 'Hiệu ứng tương tác khi cuộn trang')} Hiệu ứng tương tác khi cuộn
                  trang {chk(data.p_fx, 'Hiệu ứng hình ảnh theo concept')} Hiệu ứng hình ảnh theo
                  concept
                </td>
              </tr>
              <tr>
                <td>7</td>
                <td>Website hoặc hình ảnh tham khảo</td>
                <td>
                  {chk(data.p_ref, 'Có, tôi sẽ cung cấp đường dẫn hoặc hình ảnh')} Có, tôi sẽ cung
                  cấp đường dẫn hoặc hình ảnh: {field(data.ref)}{' '}
                  {chk(data.p_ref, 'Chưa có, cần Vietnamese Sound Label tư vấn')} Chưa có, cần
                  Vietnamese Sound Label tư vấn
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {showSig && (
        <div>
          <h3>C. Artist Signature – Thiết kế riêng</h3>
          <p>
            Bao gồm toàn bộ nội dung mục B và các thông tin bổ sung dưới đây (Hai Bên trao đổi chi
            tiết khi tư vấn):
          </p>
          <table>
            <colgroup>
              <col style={{ width: '10%' }} />
              <col style={{ width: '50%' }} />
              <col style={{ width: '40%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>STT</th>
                <th>Nội dung yêu cầu</th>
                <th>Thông tin</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1</td>
                <td>Concept, định hướng thương hiệu và yêu cầu thiết kế riêng</td>
                <td>{field(data.sigConcept)}</td>
              </tr>
              <tr>
                <td>2</td>
                <td>Tên miền riêng mong muốn (nếu có)</td>
                <td>{field(data.sigDomain)}</td>
              </tr>
              <tr>
                <td>3</td>
                <td>Tư liệu nhận diện sẵn có (logo, bảng màu, phông chữ)</td>
                <td>{field(data.sigAssets)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <h2 className="pb">PHỤ LỤC 03: ÂM NHẠC VÀ CÁC NỀN TẢNG LIÊN KẾT</h2>
      <p>
        <em>Áp dụng chung cho tất cả các gói dịch vụ.</em>
      </p>
      <table>
        <colgroup>
          <col style={{ width: '44%' }} />
          <col style={{ width: '56%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Nền tảng</th>
            <th>Đường dẫn / Nội dung</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Spotify Artist Profile URL</td>
            <td>{field(data.spotify)}</td>
          </tr>
          <tr>
            <td>Apple Music Artist URL</td>
            <td>{field(data.apple)}</td>
          </tr>
          <tr>
            <td>YouTube Channel URL</td>
            <td>{field(data.youtube)}</td>
          </tr>
          <tr>
            <td>SoundCloud URL</td>
            <td>{field(data.soundcloud)}</td>
          </tr>
          <tr>
            <td>TikTok URL</td>
            <td>{field(data.tiktok)}</td>
          </tr>
          <tr>
            <td>Instagram URL</td>
            <td>{field(data.instagram)}</td>
          </tr>
          <tr>
            <td>Facebook URL</td>
            <td>{field(data.facebook)}</td>
          </tr>
          <tr>
            <td>Website cá nhân</td>
            <td>{field(data.website)}</td>
          </tr>
          <tr>
            <td>Các nền tảng khác</td>
            <td>{field(data.others)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};
