import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export type LegalModalType = 'terms' | 'privacy' | null;

interface LegalModalsProps {
  activeModal: LegalModalType;
  onClose: () => void;
}

export const LegalModals: React.FC<LegalModalsProps> = ({ activeModal, onClose }) => {
  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, onClose]);

  if (!activeModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-slate-900 dark:text-slate-100 shadow-xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <h3 id="legal-modal-title" className="text-lg font-bold tracking-tight">
            {activeModal === 'terms'
              ? 'Điều khoản đính kèm (rút gọn)'
              : 'Chính sách quyền riêng tư (rút gọn)'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Đóng cửa sổ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activeModal === 'terms' ? (
          <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <ol className="list-decimal pl-5 space-y-2.5">
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Dịch vụ.</strong> Vietnamese
                Sound Label (Bên A) thiết lập, thiết kế và duy trì trang Artist Profile của bạn trên
                hệ thống DaraNox theo gói đã chọn.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Thanh toán.</strong> Trả trước
                bằng chuyển khoản, ghi đúng số hợp đồng. Phí không hoàn lại, trừ khi Bên A không thể
                cung cấp dịch vụ do lỗi của Bên A.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Nội dung.</strong> Bạn sở hữu
                hoặc được cấp phép hợp lệ ảnh, nhạc, văn bản, phông chữ gửi cho Bên A; không dùng
                sample, beat, hình ảnh, phông chữ lậu; không mạo danh; không chứa đường dẫn độc hại.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Xử lý vi phạm.</strong> Khi có
                khiếu nại bản quyền hoặc cảnh báo từ nền tảng, Bên A có quyền ẩn, gỡ nội dung hoặc
                tạm ngưng hồ sơ ngay. Bên vi phạm chịu bồi thường theo Điều 6 hợp đồng.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Liên lạc.</strong> Thông báo
                gửi qua email và số điện thoại/Zalo đã đăng ký là hợp lệ. Nếu có sự cố mà không phản
                hồi trong 48 giờ, Bên A có quyền tạm ngưng hoặc gỡ trang.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Chấm dứt.</strong> Báo trước
                ít nhất 07 ngày (không áp dụng khi nội dung đang bị khiếu nại). Hết hạn không gia
                hạn, dữ liệu được giữ 30 ngày.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Mã hợp đồng.</strong> Dùng để
                đăng nhập và sử dụng chung cho các dịch vụ khác của hệ thống; bạn tự bảo mật mã này.
              </li>
            </ol>
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-2">
              Bản rút gọn chỉ để tham khảo; nội dung đầy đủ nằm trong hợp đồng điện tử ở bước cuối.
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <ul className="list-disc pl-5 space-y-2.5">
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Thông tin thu thập:</strong>{' '}
                họ tên, nghệ danh, địa chỉ, số điện thoại/Zalo, email và nội dung hồ sơ bạn cung cấp.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Mục đích:</strong> ký kết và
                thực hiện hợp đồng, liên lạc, giải trình với cơ quan có thẩm quyền.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Chia sẻ:</strong> không chia
                sẻ cho bên thứ ba, trừ nhà cung cấp hạ tầng cần thiết để vận hành dịch vụ hoặc theo
                yêu cầu của cơ quan có thẩm quyền.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Lưu trữ:</strong> thông tin
                đăng ký và đơn dịch vụ được lưu an toàn trên cơ sở dữ liệu của Vietnamese Sound Label
                để tự động điền ở các lần sau; chỉ truy cập được khi có mã hợp đồng và email đã đăng
                ký.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">Liên hệ:</strong>{' '}
                vietnamesesoundteam@gmail.com
              </li>
            </ul>
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
