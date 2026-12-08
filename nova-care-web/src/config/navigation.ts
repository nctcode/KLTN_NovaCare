export interface NavSubItem {
  title: string;
  description: string;
  href: string;
  iconName: string;
  badge?: string;
}

export interface MegaItem {
  title: string;
  href: string;
  badge?: string;
  badgeType?: 'new' | 'hot' | 'popular' | 'default';
  iconName?: string;
  description?: string;
}

export interface MegaColumn {
  categoryTitle: string;
  items: MegaItem[];
}

export interface NavParentItem {
  id: string;
  title: string;
  href?: string;
  badge?: string;
  isMega?: boolean;
  megaColumns?: MegaColumn[];
  subItems?: NavSubItem[];
}

export const MAIN_NAVIGATION: NavParentItem[] = [
  {
    id: 'co-so-y-te',
    title: 'Cơ sở y tế',
    href: '/co-so-y-te',
    subItems: [
      {
        title: 'Bệnh viện công',
        description: 'Hệ thống bệnh viện tuyến Trung ương, Thành phố và Quận huyện',
        href: '/co-so-y-te?type=benh-vien-cong',
        iconName: 'Building2',
        badge: 'Uy tín'
      },
      {
        title: 'Bệnh viện tư nhân',
        description: 'Các cơ sở y tế tư nhân, bệnh viện quốc tế tiêu chuẩn cao',
        href: '/co-so-y-te?type=benh-vien-tu',
        iconName: 'Building',
      },
      {
        title: 'Phòng khám chuyên khoa',
        description: 'Phòng khám đa khoa & chuyên khoa đạt chuẩn y tế',
        href: '/co-so-y-te?type=phong-kham',
        iconName: 'Stethoscope',
      },
      {
        title: 'Trung tâm xét nghiệm & CĐHA',
        description: 'Trung tâm xét nghiệm máu, siêu âm, X-quang, MRI hiện đại',
        href: '/co-so-y-te?type=xet-nghiem',
        iconName: 'Activity',
      },
      {
        title: 'Tất cả cơ sở y tế',
        description: 'Xem toàn bộ danh sách 100+ bệnh viện và phòng khám',
        href: '/co-so-y-te',
        iconName: 'LayoutGrid',
      }
    ]
  },
  {
    id: 'dat-kham',
    title: 'Đặt khám',
    href: '/co-so-y-te',
    subItems: [
      {
        title: 'Đặt khám theo bác sĩ',
        description: 'Tìm bác sĩ chuyên khoa giỏi và chọn khung giờ phù hợp',
        href: '/bac-si',
        iconName: 'UserCheck',
        badge: 'HOT',
      },
      {
        title: 'Đặt khám chuyên khoa',
        description: 'Lựa chọn nhanh hơn 30+ chuyên khoa thăm khám chuẩn hóa',
        href: '/chuyen-khoa',
        iconName: 'Sparkles',
      },
      {
        title: 'Đặt khám dịch vụ tại cơ sở',
        description: 'Đặt lịch dịch vụ y tế & lấy số tiếp nhận tự động',
        href: '/dat-kham-co-so?mode=service',
        iconName: 'Building2',
      },
      {
        title: 'Đặt khám ngoài giờ',
        description: 'Thăm khám linh hoạt buổi tối, Thứ Bảy và Chủ Nhật',
        href: '/dat-kham-co-so?mode=out_of_hours',
        iconName: 'Activity',
      },
      {
        title: 'Tư vấn video với bác sĩ',
        description: 'Khám trực tuyến 1-1 qua LiveKit WebRTC & chia sẻ bệnh án',
        href: '/tu-van',
        iconName: 'Video',
      }
    ]
  },
  {
    id: 'huong-dan',
    title: 'Hướng dẫn',
    href: '/huong-dan',
    subItems: [
      {
        title: 'Hướng dẫn đặt lịch khám',
        description: 'Các bước đặt hẹn khám nhanh chóng trên website NovaCare',
        href: '/huong-dan/dat-lich',
        iconName: 'Compass',
      },
      {
        title: 'Quy trình khám tại bệnh viện',
        description: 'Quy trình tiếp đón, nhận sổ và khám tại cơ sở y tế',
        href: '/huong-dan/quy-trinh-kham',
        iconName: 'FileText',
      },
      {
        title: 'Hướng dẫn thanh toán & Hoàn phí',
        description: 'Thông tin phương thức thanh toán, hoàn bù và hủy lịch',
        href: '/huong-dan/thanh-toan',
        iconName: 'CreditCard',
      },
      {
        title: 'Câu hỏi thường gặp (FAQ)',
        description: 'Giải đáp các thắc mắc phổ biến của người bệnh',
        href: '/cau-hoi-thuong-gap',
        iconName: 'HelpCircle',
      },
      {
        title: 'Tải ứng dụng Android (APK)',
        description: 'Cài đặt ứng dụng NovaCare Bệnh nhân & Bác sĩ qua QR',
        href: '/tai-ung-dung',
        iconName: 'Smartphone',
        badge: 'APK',
      }
    ]
  },
  {
    id: 'lien-he-hop-tac',
    title: 'Liên hệ hợp tác',
    href: '/lien-he-hop-tac',
    subItems: [
      {
        title: 'Đăng ký hợp tác Cơ sở y tế',
        description: 'Dành cho Bệnh viện, Phòng khám muốn tham gia hệ thống',
        href: '/lien-he-hop-tac?type=co-so-y-te',
        iconName: 'Building2',
      },
      {
        title: 'Đăng ký Bác sĩ tham gia',
        description: 'Dành cho Bác sĩ muốn mở lịch khám và tư vấn trực tuyến',
        href: '/lien-he-hop-tac?type=bac-si',
        iconName: 'UserPlus',
      },
      {
        title: 'Về chúng tôi (NovaCare)',
        description: 'Giới thiệu về sứ mệnh, giá trị cốt lõi và đội ngũ NovaCare',
        href: '/ve-chung-toi',
        iconName: 'Info',
      },
      {
        title: 'Hotline & Hỗ trợ khách hàng',
        description: 'Liên hệ với đội ngũ CSKH NovaCare 24/7',
        href: '/lien-he',
        iconName: 'PhoneCall',
      }
    ]
  }
];
