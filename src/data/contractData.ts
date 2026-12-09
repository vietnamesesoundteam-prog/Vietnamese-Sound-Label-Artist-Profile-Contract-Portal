export type PackageKey = 'basic' | 'plus' | 'sig';
export type ServiceKey = 'artist-profile' | 'distribution' | 'mixing';
export type RegistrationOptionKey = 'artist-profile' | 'membership';

export interface PublicConfig {
  codePrefix: string;
  bankNo: string;
  bankName: string;
  bankOwner: string;
  vat: string;
  penalty: string;
  zalo: string;
}

export interface OrderRecord {
  id: number;
  seq: number;
  service: string;
  package: string;
  months: number;
  amount: number;
  answers: string;
  sign_name: string;
  status: string;
  created_at: string;
}

export interface ContractRecord {
  seq: number;
  email: string;
  profile: string;
  links: string | null;
  created_at: string;
}

export interface PortalFormState {
  has: 'new' | 'old';
  loginCode: string;
  loginEmail: string;
  reqId: string;
  short: string;
  code: string;
  fullName: string;
  artist: string;
  email: string;
  phone: string;
  addr: string;
  role: string;
  site: string;
  siteUrl: string;
  src: string;
  srcOther: string;
  affil: string;
  affilName: string;
  selectedServices: RegistrationOptionKey[];
  terms: boolean;
  pkg: PackageKey | '';
  mo: number;
  b_style: string;
  b_palette: string;
  b_cover: string;
  coverDriveFiles: string[];
  b_content: string[];
  b_feat: string;
  p_style: string;
  plusStyleOther: string;
  p_color: string;
  hex: string;
  p_bg: string;
  p_layout: string;
  p_areas: string[];
  p_fx: string;
  p_ref: string;
  ref: string;
  sigConcept: string;
  sigDomain: string;
  sigAssets: string;
  spotify: string;
  apple: string;
  youtube: string;
  soundcloud: string;
  tiktok: string;
  instagram: string;
  facebook: string;
  website: string;
  others: string;
  agree: boolean;
  signName: string;
  savedOrderId: number | null;
}

export const INITIAL_FORM_STATE: PortalFormState = {
  has: 'new',
  loginCode: '',
  loginEmail: '',
  reqId: '',
  short: '',
  code: '',
  fullName: '',
  artist: '',
  email: '',
  phone: '',
  addr: '',
  role: '',
  site: '',
  siteUrl: '',
  src: '',
  srcOther: '',
  affil: '',
  affilName: '',
  selectedServices: ['artist-profile'],
  terms: false,
  pkg: '',
  mo: 1,
  b_style: '',
  b_palette: '',
  b_cover: '',
  coverDriveFiles: [],
  b_content: [],
  b_feat: '',
  p_style: '',
  plusStyleOther: '',
  p_color: '',
  hex: '',
  p_bg: '',
  p_layout: '',
  p_areas: [],
  p_fx: '',
  p_ref: '',
  ref: '',
  sigConcept: '',
  sigDomain: '',
  sigAssets: '',
  spotify: '',
  apple: '',
  youtube: '',
  soundcloud: '',
  tiktok: '',
  instagram: '',
  facebook: '',
  website: '',
  others: '',
  agree: false,
  signName: '',
  savedOrderId: null,
};

export interface PackageInfo {
  id: PackageKey;
  name: string;
  subtitle: string;
  listPrice: number;
  effectivePrice: number;
  summary: string;
  revisions: string;
  features: string[];
}

export const PACKAGES: Record<PackageKey, PackageInfo> = {
  basic: {
    id: 'basic',
    name: 'Artist Basic',
    subtitle: 'Cá nhân hóa cơ bản',
    listPrice: 49000,
    effectivePrice: 28000,
    summary: 'Trang hồ sơ chuyên nghiệp, nhanh chóng và tiết kiệm cho nghệ sĩ mới.',
    revisions: '01 lần chỉnh sửa miễn phí',
    features: [
      'Template có sẵn, chọn một bảng màu định sẵn',
      'Ảnh đại diện và ảnh bìa theo kích thước cố định',
      'Biography, liên kết mạng xã hội và nền tảng âm nhạc',
      'Hiển thị một sản phẩm âm nhạc nổi bật',
      'Đường dẫn thuộc hệ thống DaraNox',
    ],
  },
  plus: {
    id: 'plus',
    name: 'Artist Plus',
    subtitle: 'Cá nhân hóa nâng cao',
    listPrice: 99000,
    effectivePrice: 99000,
    summary: 'Xây dựng hình ảnh có định hướng, tạo dấu ấn riêng cho nghệ sĩ phát triển.',
    revisions: '02 lần chỉnh sửa miễn phí',
    features: [
      'Toàn bộ tính năng của Artist Basic',
      'Màu sắc riêng, ảnh nền riêng hoặc theo chủ đề',
      'Tùy chỉnh vị trí, thứ tự và cách hiển thị các khối',
      'Hiệu ứng chuyển động và tương tác nâng cao',
      'Khu vực riêng: Biography, Discography, Achievements…',
      'Đường dẫn phụ mang tên nghệ sĩ (nếu hệ thống hỗ trợ)',
    ],
  },
  sig: {
    id: 'sig',
    name: 'Artist Signature',
    subtitle: 'Thiết kế riêng',
    listPrice: 199000,
    effectivePrice: 199000,
    summary: 'Dành cho nghệ sĩ đã có định hướng thương hiệu và muốn sở hữu bản sắc riêng.',
    revisions: 'Theo thỏa thuận trực tiếp',
    features: [
      'Toàn bộ tính năng của Artist Plus',
      'Giao diện, bố cục, hiệu ứng thiết kế riêng độc quyền',
      'Xây dựng concept hình ảnh và nhận diện trực quan',
      'Trang nội dung mở rộng theo nhu cầu',
      'Tên miền riêng theo điều kiện triển khai',
      'Tư vấn và định hướng trình bày hình ảnh nghệ sĩ',
    ],
  },
};

export interface QuestionDef {
  key: keyof PortalFormState;
  question: string;
  options: string[];
  multi?: boolean;
}

export const BASIC_QUESTIONS: QuestionDef[] = [
  {
    key: 'b_style',
    question: 'Bạn muốn sử dụng phong cách giao diện nào?',
    options: [
      'Minimal – Tối giản',
      'Dark – Tông tối',
      'Vintage – Cổ điển',
      'Modern – Hiện đại',
      'Chưa có lựa chọn cụ thể',
    ],
  },
  {
    key: 'b_palette',
    question: 'Vui lòng lựa chọn bảng màu chủ đề của trang Artist Profile',
    options: [
      'Đen – Trắng',
      'Đỏ – Đen',
      'Xanh dương',
      'Tím',
      'Hồng',
      'Nâu – Be',
      'Hệ thống tự chọn màu',
    ],
  },
  {
    key: 'b_cover',
    question: 'Bạn muốn hiển thị hình ảnh cá nhân/ logo theo hình thức nào?',
    options: ['Sử dụng ảnh tôi cung cấp', 'Không hiển thị hình ảnh'],
  },
  {
    key: 'b_content',
    question: 'Bạn muốn đưa nội dung nào lên trang hồ sơ?',
    options: ['Biography', 'Social Media', 'Music Platforms', 'Latest Release', 'Contact'],
    multi: true,
  },
  {
    key: 'b_feat',
    question: 'Bạn muốn chọn sản phẩm âm nhạc nào làm nội dung nổi bật?',
    options: ['Single', 'EP', 'Album', 'MV / Music Video', 'Chưa có'],
  },
];

export const PLUS_QUESTIONS: QuestionDef[] = [
  {
    key: 'p_style',
    question: 'Bạn muốn định hướng hình ảnh tổng thể theo phong cách nào?',
    options: [
      'Minimalist',
      'Underground / Hip-hop',
      'Japanese / Retro',
      'Cyberpunk / Futuristic',
      'Luxury / Editorial',
      'Artistic / Experimental',
      'Phong cách riêng',
    ],
  },
  {
    key: 'p_color',
    question: 'Bạn muốn sử dụng màu sắc chủ đạo nào?',
    options: [
      'Tự chọn mã màu HEX',
      'Chọn từ bảng màu gợi ý',
      'Để Vietnamese Sound Label tư vấn',
    ],
  },
  {
    key: 'p_bg',
    question: 'Bạn có muốn tải hình nền riêng không?',
    options: ['Có, tôi sẽ cung cấp hình ảnh', 'Không, hãy sử dụng hình nền có sẵn'],
  },
  {
    key: 'p_layout',
    question: 'Bạn muốn bố trí nội dung theo cách nào?',
    options: [
      'Giữ bố cục tiêu chuẩn',
      'Ưu tiên phần âm nhạc',
      'Ưu tiên phần hình ảnh và Biography',
      'Tùy chỉnh thứ tự từng khu vực',
    ],
  },
  {
    key: 'p_areas',
    question: 'Bạn muốn bổ sung những khu vực nào?',
    options: [
      'Discography – Danh sách phát hành',
      'Achievements – Thành tựu',
      'Upcoming Events – Sự kiện',
      'Gallery – Bộ sưu tập hình ảnh',
      'Merchandise – Sản phẩm',
      'About – Giới thiệu mở rộng',
    ],
    multi: true,
  },
  {
    key: 'p_fx',
    question: 'Bạn muốn hiệu ứng giao diện ở mức độ nào?',
    options: [
      'Không cần hiệu ứng bổ sung',
      'Hiệu ứng chuyển động nhẹ',
      'Hiệu ứng tương tác khi cuộn trang',
      'Hiệu ứng hình ảnh theo concept',
    ],
  },
  {
    key: 'p_ref',
    question: 'Bạn có website hoặc hình ảnh tham khảo cho trang hồ sơ mong muốn không?',
    options: [
      'Có, tôi sẽ cung cấp đường dẫn hoặc hình ảnh',
      'Chưa có, cần Vietnamese Sound Label tư vấn',
    ],
  },
];

export const CONDITIONAL_INPUTS: Record<string, { field: keyof PortalFormState; placeholder: string }> = {
  Có: { field: 'siteUrl', placeholder: 'Đường dẫn trang Artist Profile / website' },
  Khác: { field: 'srcOther', placeholder: 'Bạn biết đến qua đâu?' },
  'Trực thuộc đơn vị quản lý/label': { field: 'affilName', placeholder: 'Tên đơn vị quản lý / label' },
  'Phong cách riêng': { field: 'plusStyleOther', placeholder: 'Mô tả phong cách của bạn' },
  'Tự chọn mã màu HEX': { field: 'hex', placeholder: '#RRGGBB' },
  'Có, tôi sẽ cung cấp đường dẫn hoặc hình ảnh': {
    field: 'ref',
    placeholder: 'Đường dẫn hoặc mô tả hình ảnh tham khảo',
  },
};

export interface PlatformLinkDef {
  key: keyof PortalFormState;
  label: string;
}

export const PLATFORM_LINKS: PlatformLinkDef[] = [
  { key: 'spotify', label: 'Spotify Artist Profile URL' },
  { key: 'apple', label: 'Apple Music Artist URL' },
  { key: 'youtube', label: 'YouTube Channel URL' },
  { key: 'soundcloud', label: 'SoundCloud URL' },
  { key: 'tiktok', label: 'TikTok URL' },
  { key: 'instagram', label: 'Instagram URL' },
  { key: 'facebook', label: 'Facebook URL' },
  { key: 'website', label: 'Website cá nhân' },
  { key: 'others', label: 'Các nền tảng khác' },
];

export const REGISTRATION_SERVICE_OPTIONS: Array<{
  id: RegistrationOptionKey;
  label: string;
  note?: string;
}> = [
  { id: 'artist-profile', label: 'Artist Profile' },
  {
    id: 'membership',
    label: 'Đăng ký thành viên Vietnamese Sound Label',
    note: 'Ký kết hợp đồng với Vietnamese Sound Label, nhận các ưu đãi khi sử dụng Artist Profile, phát hành nhạc số, sản xuất âm nhạc trực tuyến,...',
  },
];

export const ADDITIONAL_SERVICES: Array<{
  service: Exclude<ServiceKey, 'artist-profile'>;
  title: string;
  description: string;
  packages: Array<{ id: string; name: string; price: number; detail: string }>;
}> = [
  {
    service: 'distribution',
    title: 'Phát hành nhạc số (Distribution)',
    description:
      'Phân phối ca khúc lên Spotify, Apple Music, TikTok, YouTube Music với cùng mã hợp đồng nghệ sĩ đã cấp.',
    packages: [
      {
        id: 'single_release',
        name: 'Phát hành Single',
        price: 199000,
        detail: '1 bài hát · ISRC/UPC · giữ nguyên quyền tác giả',
      },
      {
        id: 'ep_release',
        name: 'Phát hành EP (2–6 bài)',
        price: 499000,
        detail: 'Tối đa 6 track · pitch playlist & đồng bộ lời bài hát',
      },
      {
        id: 'album_release',
        name: 'Phát hành Album',
        price: 899000,
        detail: 'Trên 7 track · quản lý bản quyền Content ID & đối soát',
      },
    ],
  },
  {
    service: 'mixing',
    title: 'Mixing & Mastering Studio',
    description:
      'Xử lý âm thanh đạt chuẩn phát hành thương mại (-14 LUFS streaming) trực tiếp từ dự án của bạn.',
    packages: [
      {
        id: 'mix_standard',
        name: 'Vocal Mixing & Mastering',
        price: 500000,
        detail: 'Beat 2-track + vocal stems · 2 lượt chỉnh sửa',
      },
      {
        id: 'mix_master_pro',
        name: 'Full Multitrack Mixing & Mastering',
        price: 1200000,
        detail: 'Toàn bộ track nhạc cụ & vocal · chuẩn phát hành quốc tế',
      },
      {
        id: 'full_production',
        name: 'Sản xuất & Hoàn thiện trọn gói',
        price: 2500000,
        detail: 'Phối khí, thu âm hướng dẫn, mixing & mastering hoàn chỉnh',
      },
    ],
  },
];

export const PROFILE_KEYS = [
  'fullName',
  'artist',
  'email',
  'phone',
  'addr',
  'role',
  'site',
  'siteUrl',
  'src',
  'srcOther',
  'affil',
  'affilName',
  'services',
] as const;

export function parseServicesList(raw?: string): RegistrationOptionKey[] {
  const tokens = String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const result: RegistrationOptionKey[] = [];
  if (tokens.includes('artist-profile')) result.push('artist-profile');
  if (
    tokens.includes('membership') ||
    tokens.includes('distribution') ||
    tokens.includes('mixing')
  ) {
    result.push('membership');
  }
  return result.length > 0 ? result : ['artist-profile'];
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: 'Chờ thanh toán',
  paid: 'Đã thanh toán',
  in_progress: 'Đang thiết lập',
  active: 'Đang hoạt động',
  cancelled: 'Đã hủy',
};

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export function calculatePackageAmount(pkg: PackageKey | '', months: number): number {
  if (!pkg) return 0;
  return PACKAGES[pkg].effectivePrice * (months || 1);
}

export function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCodeInput(value: string): string {
  return String(value || '')
    .toUpperCase()
    .replace(/\/.*$/, '')
    .replace(/\s/g, '');
}
