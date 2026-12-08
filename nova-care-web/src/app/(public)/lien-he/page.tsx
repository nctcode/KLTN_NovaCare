import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  MessageSquare,
  ShieldCheck,
  Building2,
  ArrowRight,
  Compass,
  HelpCircle,
  FileSearch,
  Smartphone,
} from 'lucide-react';

export default function ContactPage() {
  return (
    <div className="bg-[#F8F9FA] min-h-screen pb-16">
      {/* Banner */}
      <section className="bg-[#0c4b39] text-white py-16 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(102,255,51,0.1),transparent_50%)]" />
        <div className="container-custom relative z-10 text-center">
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-extrabold mb-4 tracking-tight">
            Liên hệ với <span className="text-[#66FF33]">NovaCare</span>
          </h1>
          <p className="text-white/80 max-w-2xl mx-auto text-base md:text-lg leading-relaxed">
            Kênh thông tin hỗ trợ chính thức dành cho người bệnh, bác sĩ và các cơ sở y tế đối tác trên toàn hệ thống NovaCare.
          </p>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="container-custom mt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contact Info (Left Column) - 5 Columns */}
          <div className="lg:col-span-5 space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-secondary tracking-tight mb-2">Thông tin liên hệ</h2>
              <p className="text-gray-500 text-sm">
                Vui lòng liên hệ trực tiếp qua số hotline hoặc gửi thư điện tử để được phản hồi nhanh nhất.
              </p>
            </div>

            <Card className="border border-gray-200/60 shadow-sm rounded-2xl overflow-hidden bg-white">
              <CardContent className="p-6 space-y-6">
                {/* Phone */}
                <div className="flex gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-pink-500/10 text-pink-500 flex items-center justify-center shrink-0">
                    <Phone className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-secondary text-base">Đường dây nóng</h3>
                    <a href="tel:19001234" className="text-xl font-extrabold text-[#0c4b39] mt-1 inline-block hover:underline">
                      1900 1234
                    </a>
                    <p className="text-xs text-gray-400 mt-0.5">Hỗ trợ 24/7 cho các trường hợp khẩn cấp</p>
                  </div>
                </div>

                {/* Email */}
                <div className="flex gap-4 border-t border-gray-100 pt-6">
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                    <Mail className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-secondary text-base">Thư điện tử</h3>
                    <a
                      href="mailto:support@novacare.vn"
                      className="text-base font-semibold text-gray-700 mt-1 inline-block hover:text-[#0c4b39] hover:underline"
                    >
                      support@novacare.vn
                    </a>
                    <p className="text-xs text-gray-400 mt-0.5">Giải đáp thắc mắc và hỗ trợ kỹ thuật</p>
                  </div>
                </div>

                {/* Address */}
                <div className="flex gap-4 border-t border-gray-100 pt-6">
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                    <MapPin className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-secondary text-base">Địa chỉ trụ sở</h3>
                    <p className="text-sm text-gray-700 mt-1 leading-relaxed">
                      12 Nguyễn Văn Bảo, Phường 1, Quận Gò Vấp, Thành phố Hồ Chí Minh, Việt Nam
                    </p>
                  </div>
                </div>

                {/* Working hours */}
                <div className="flex gap-4 border-t border-gray-100 pt-6">
                  <div className="w-12 h-12 rounded-2xl bg-green-500/10 text-green-600 flex items-center justify-center shrink-0">
                    <Clock className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-secondary text-base">Giờ làm việc</h3>
                    <p className="text-sm text-gray-700 mt-1">
                      Thứ Hai - Thứ Sáu: 08:00 - 17:30 <br />
                      Thứ Bảy: 08:00 - 12:00
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Support guarantee badge */}
            <div className="bg-[#0c4b39]/5 border border-[#0c4b39]/10 rounded-2xl p-5 flex gap-4 items-center">
              <ShieldCheck className="h-10 w-10 text-[#4CAF50] shrink-0" />
              <div>
                <h4 className="font-bold text-secondary text-sm">Bảo mật &amp; an toàn</h4>
                <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                  Mọi thông tin liên hệ và trao đổi của bạn đều được chúng tôi bảo mật tuyệt đối theo chính sách bảo mật của NovaCare.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Real Support & Partner Actions - 7 Columns */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-secondary tracking-tight mb-2">Kênh hỗ trợ &amp; Kết nối trực tuyến</h2>
              <p className="text-gray-500 text-sm">
                Chọn đúng kênh tiếp nhận bên dưới để được hệ thống xử lý trực tiếp và nhanh chóng.
              </p>
            </div>

            {/* Card 1: Quick Patient Support */}
            <Card className="border border-gray-200/60 shadow-sm rounded-2xl bg-white overflow-hidden">
              <CardContent className="p-6 md:p-7 space-y-5">
                <div>
                  <span className="inline-block px-2.5 py-1 rounded-md bg-emerald-50 text-[#0c4b39] text-xs font-bold mb-2">
                    DÀNH CHO NGƯỜI BỆNH
                  </span>
                  <h3 className="text-xl font-bold text-secondary">Hỗ trợ nhanh &amp; Tra cứu trực tuyến</h3>
                  <p className="text-sm text-gray-600 mt-1 leading-relaxed">
                    Tra cứu hướng dẫn đặt lịch, hồ sơ y tế liên thông hoặc liên hệ trực tiếp tổng đài hỗ trợ 24/7.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Link
                    href="/huong-dan"
                    className="flex items-center gap-3 p-3.5 rounded-xl border border-gray-200 hover:border-[#0c4b39]/40 hover:bg-emerald-50/40 transition"
                  >
                    <Compass className="h-5 w-5 text-[#0c4b39] shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-gray-900">Hướng dẫn đặt khám</div>
                      <div className="text-xs text-gray-500">Quy trình tiếp đón &amp; thanh toán</div>
                    </div>
                  </Link>

                  <Link
                    href="/cau-hoi-thuong-gap"
                    className="flex items-center gap-3 p-3.5 rounded-xl border border-gray-200 hover:border-[#0c4b39]/40 hover:bg-emerald-50/40 transition"
                  >
                    <HelpCircle className="h-5 w-5 text-[#0c4b39] shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-gray-900">Câu hỏi thường gặp</div>
                      <div className="text-xs text-gray-500">Giải đáp thắc mắc phổ biến</div>
                    </div>
                  </Link>

                  <Link
                    href="/tra-cuu-ho-so"
                    className="flex items-center gap-3 p-3.5 rounded-xl border border-gray-200 hover:border-[#0c4b39]/40 hover:bg-emerald-50/40 transition"
                  >
                    <FileSearch className="h-5 w-5 text-[#0c4b39] shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-gray-900">Tra cứu hồ sơ y tế</div>
                      <div className="text-xs text-gray-500">Hộ chiếu y tế &amp; quyền chia sẻ</div>
                    </div>
                  </Link>

                  <Link
                    href="/tai-ung-dung"
                    className="flex items-center gap-3 p-3.5 rounded-xl border border-gray-200 hover:border-[#0c4b39]/40 hover:bg-emerald-50/40 transition"
                  >
                    <Smartphone className="h-5 w-5 text-[#0c4b39] shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-gray-900">Ứng dụng Android</div>
                      <div className="text-xs text-gray-500">Tải APK Bệnh nhân &amp; Bác sĩ</div>
                    </div>
                  </Link>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  <a
                    href="tel:19001234"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0c4b39] hover:bg-[#09382b] text-white text-sm font-semibold transition"
                  >
                    <Phone className="h-4 w-4" />
                    Gọi Hotline 1900 1234
                  </a>
                  <a
                    href="mailto:support@novacare.vn"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-800 text-sm font-semibold transition"
                  >
                    <Mail className="h-4 w-4" />
                    Gửi Email support@novacare.vn
                  </a>
                </div>
              </CardContent>
            </Card>

            {/* Card 2: Real Partner Registration CTA */}
            <Card className="border border-emerald-200 shadow-sm rounded-2xl bg-gradient-to-br from-[#0c4b39] to-[#083427] text-white overflow-hidden">
              <CardContent className="p-6 md:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/10 text-emerald-200 text-xs font-bold">
                    <Building2 className="h-3.5 w-3.5" />
                    DÀNH CHO CƠ SỞ Y TẾ &amp; BÁC SĨ
                  </div>
                  <h3 className="text-xl font-bold">Đăng ký hợp tác triển khai NovaCare</h3>
                  <p className="text-sm text-emerald-100/85 leading-relaxed">
                    Gửi yêu cầu hợp tác trực tuyến để quản trị viên thẩm định, phê duyệt và kích hoạt cổng quản trị cơ sở y tế trong 24 giờ.
                  </p>
                </div>
                <Link
                  href="/lien-he-hop-tac"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#66FF33] hover:bg-[#5ae62c] text-[#0c4b39] font-bold text-sm shrink-0 transition shadow-sm"
                >
                  <span>Đăng ký hợp tác</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Google Map Section */}
        <div className="mt-16 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0c4b39]/10 text-[#0c4b39] flex items-center justify-center">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-secondary tracking-tight">Vị trí của chúng tôi</h2>
              <p className="text-gray-500 text-xs mt-0.5">Xem vị trí trụ sở chính của NovaCare trên bản đồ</p>
            </div>
          </div>

          <Card className="border border-gray-200/60 shadow-md rounded-2xl overflow-hidden bg-white">
            <div className="h-[400px] w-full relative">
              <iframe
                src="https://maps.google.com/maps?q=Đại học Công nghiệp Thành phố Hồ Chí Minh, 12 Nguyễn Văn Bảo, Phường 1, Gò Vấp, Thành phố Hồ Chí Minh&t=&z=15&ie=UTF8&iwloc=&output=embed"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen={true}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="grayscale-[20%] contrast-[110%]"
              ></iframe>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
