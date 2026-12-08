'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import {
  Smartphone,
  Download,
  Stethoscope,
  UserCheck,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  HeartPulse,
  Video,
  CalendarCheck,
  Info,
  ArrowRight,
} from 'lucide-react';

interface ApkItemMeta {
  filename: string;
  sizeBytes: number;
  sha256?: string;
  minAndroid: string;
  serverUrl: string;
}

interface ReleaseMeta {
  version: string;
  commitSha?: string;
  builtAt: string;
  patient: ApkItemMeta;
  doctor: ApkItemMeta;
}

const DEFAULT_ORIGIN = 'https://novacare-health.me';

function formatBytesToMb(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Đang cập nhật';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatBuildDate(iso?: string): string {
  if (!iso) return 'Chưa phát hành';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DownloadAppPage() {
  const [origin, setOrigin] = useState(DEFAULT_ORIGIN);
  const [meta, setMeta] = useState<ReleaseMeta | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setOrigin(window.location.origin);
    }

    let active = true;
    fetch('/downloads/release-meta.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ReleaseMeta | null) => {
        if (active && data) {
          setMeta(data);
        }
      })
      .catch(() => {
        // Gracefully fall back to waiting banner
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const patientDownloadPath = '/downloads/NovaCare-Patient.apk';
  const doctorDownloadPath = '/downloads/NovaCare-Doctor.apk';
  const patientQrUrl = `${origin}${patientDownloadPath}`;
  const doctorQrUrl = `${origin}${doctorDownloadPath}`;
  const isPublished = Boolean(meta?.patient && meta?.doctor);

  const apps = [
    {
      id: 'patient',
      badge: 'DÀNH CHO NGƯỜI BỆNH',
      title: 'NovaCare Bệnh nhân',
      subtitle: 'Ứng dụng Android Native · Đo PPG & AI Sàng lọc',
      icon: UserCheck,
      accentBg: 'bg-emerald-50 border-emerald-200',
      badgeClass: 'bg-[#0c4b39] text-white',
      buttonClass: 'bg-[#0c4b39] hover:bg-[#09382b] text-white',
      downloadPath: patientDownloadPath,
      qrUrl: patientQrUrl,
      apkMeta: meta?.patient,
      features: [
        { icon: Sparkles, text: 'Sàng lọc triệu chứng AI đa phương thức (chữ, giọng nói, ảnh)' },
        { icon: HeartPulse, text: 'Đo nhịp tim không xâm lấn qua Camera PPG & đèn flash' },
        { icon: CalendarCheck, text: 'Đặt lịch 4 hình thức, thanh toán VNPay & check-in QR' },
        { icon: Video, text: 'Khám tư vấn từ xa LiveKit WebRTC & Hộ chiếu Y tế' },
      ],
    },
    {
      id: 'doctor',
      badge: 'DÀNH CHO BÁC SĨ',
      title: 'NovaCare Bác sĩ',
      subtitle: 'Ứng dụng Android Native · Tiếp nhận & Tư vấn từ xa',
      icon: Stethoscope,
      accentBg: 'bg-teal-50 border-teal-200',
      badgeClass: 'bg-teal-800 text-white',
      buttonClass: 'bg-teal-700 hover:bg-teal-800 text-white',
      downloadPath: doctorDownloadPath,
      qrUrl: doctorQrUrl,
      apkMeta: meta?.doctor,
      features: [
        { icon: CalendarCheck, text: 'Theo dõi ca trực và danh sách lịch hẹn theo thời gian thực' },
        { icon: Sparkles, text: 'Xem trước phiếu sàng lọc AI, cảnh báo cờ đỏ & sinh hiệu PPG' },
        { icon: ShieldCheck, text: 'Xem hồ sơ bệnh án cũ được bệnh nhân cấp quyền chia sẻ' },
        { icon: Video, text: 'Nhắn tin chuyên môn & gọi video tư vấn từ xa LiveKit' },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#f3faf7] via-white to-gray-50">
      {/* Hero Banner */}
      <section className="bg-[#0c4b39] text-white py-12 md:py-16 relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-emerald-400/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 w-72 h-72 rounded-full bg-teal-300/10 blur-3xl pointer-events-none" />

        <div className="container-custom relative z-10 max-w-5xl mx-auto px-4 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-semibold tracking-wide mb-4">
            <Smartphone className="h-4 w-4 text-emerald-300" />
            <span>PHIÊN BẢN ANDROID CHÍNH THỨC (APK)</span>
          </div>

          <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">
            Tải ứng dụng di động NovaCare
          </h1>
          <p className="text-emerald-100/90 text-sm md:text-base max-w-2xl mx-auto leading-relaxed">
            Quét mã QR bằng điện thoại Android hoặc bấm tải trực tiếp tệp cài đặt APK kết nối sẵn với hệ thống Production{' '}
            <span className="font-semibold text-white">novacare-health.me</span>.
          </p>

          {meta && (
            <div className="mt-6 inline-flex flex-wrap items-center justify-center gap-4 px-4 py-2 rounded-xl bg-black/20 border border-white/15 text-xs text-emerald-100">
              <span>
                Phiên bản: <strong className="text-white">{meta.version}</strong>
              </span>
              <span className="text-white/30">|</span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-emerald-300" />
                Cập nhật: <strong className="text-white">{formatBuildDate(meta.builtAt)}</strong>
              </span>
              <span className="text-white/30">|</span>
              <span>Yêu cầu: <strong className="text-white">Android 10+ (API 29)</strong></span>
            </div>
          )}
        </div>
      </section>

      {/* Main Content */}
      <section className="container-custom max-w-5xl mx-auto px-4 py-10 md:py-12">
        {!loading && !isPublished && (
          <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 p-4 md:p-5 flex items-start gap-3 text-amber-900">
            <Info className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm leading-relaxed">
              <p className="font-semibold">Bản cài đặt APK đang được chuẩn bị phát hành từ GitHub Actions.</p>
              <p className="text-amber-800/90 mt-1">
                Ngay sau khi workflow <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">CD - Build &amp; Publish Android APKs</code> hoàn tất, nút tải và mã QR bên dưới sẽ tự động sẵn sàng tải xuống.
              </p>
            </div>
          </div>
        )}

        {/* Two APK Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          {apps.map((app) => {
            const Icon = app.icon;
            return (
              <div
                key={app.id}
                className="rounded-2xl bg-white border border-gray-200 shadow-sm hover:shadow-md transition-shadow p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <span className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide mb-2 ${app.badgeClass}`}>
                        {app.badge}
                      </span>
                      <h2 className="text-xl font-bold text-gray-900">{app.title}</h2>
                      <p className="text-xs text-gray-500 mt-0.5">{app.subtitle}</p>
                    </div>
                    <div className={`p-3 rounded-xl border ${app.accentBg}`}>
                      <Icon className="h-6 w-6 text-[#0c4b39]" />
                    </div>
                  </div>

                  {/* QR + Metadata Box */}
                  <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-4 mb-5 flex flex-col sm:flex-row items-center gap-4">
                    <div className="bg-white p-2.5 rounded-lg border border-gray-200 shadow-xs shrink-0">
                      <QRCodeSVG
                        value={app.qrUrl}
                        size={112}
                        level="M"
                        bgColor="#ffffff"
                        fgColor="#0c4b39"
                      />
                    </div>
                    <div className="text-xs text-gray-600 space-y-1.5 text-center sm:text-left">
                      <p className="font-semibold text-gray-800 text-sm">Quét QR để tải trên điện thoại</p>
                      <p>
                        Tệp: <code className="px-1.5 py-0.5 bg-white border border-gray-200 rounded font-mono text-[11px] text-gray-800">{app.apkMeta?.filename || app.downloadPath.split('/').pop()}</code>
                      </p>
                      <p>
                        Dung lượng: <strong className="text-gray-900">{formatBytesToMb(app.apkMeta?.sizeBytes)}</strong>
                      </p>
                      <p>
                        Hệ điều hành: <strong className="text-gray-900">{app.apkMeta?.minAndroid || 'Android 10+ (API 29)'}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Features */}
                  <ul className="space-y-2.5 mb-6">
                    {app.features.map((feat, idx) => {
                      const FeatIcon = feat.icon;
                      return (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-gray-700">
                          <FeatIcon className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{feat.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Download CTA */}
                <div>
                  {isPublished || loading ? (
                    <a
                      href={app.downloadPath}
                      download
                      className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition ${app.buttonClass}`}
                    >
                      <Download className="h-4 w-4" />
                      <span>Tải xuống {app.apkMeta?.filename || 'APK'}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm bg-gray-200 text-gray-500 cursor-not-allowed"
                    >
                      <Clock className="h-4 w-4" />
                      <span>Đang chờ bản build APK đầu tiên</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* 3-Step Installation Guide */}
        <div className="mt-10 rounded-2xl bg-white border border-gray-200 p-6 md:p-8 shadow-xs">
          <div className="flex items-center gap-2.5 mb-5">
            <ShieldCheck className="h-5 w-5 text-[#0c4b39]" />
            <h3 className="text-lg font-bold text-gray-900">Hướng dẫn cài đặt file APK trên điện thoại Android (3 bước)</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-xl bg-gray-50 p-4 border border-gray-100">
              <div className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#0c4b39] text-white text-xs font-bold mb-2.5">
                1
              </div>
              <h4 className="font-semibold text-gray-900 text-sm mb-1">Tải tệp cài đặt APK</h4>
              <p className="text-xs text-gray-600 leading-relaxed">
                Dùng camera điện thoại hoặc Zalo/Chrome quét mã QR tương ứng (Bệnh nhân hoặc Bác sĩ), sau đó bấm tải tệp <code className="font-mono">.apk</code> về máy.
              </p>
            </div>

            <div className="rounded-xl bg-gray-50 p-4 border border-gray-100">
              <div className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#0c4b39] text-white text-xs font-bold mb-2.5">
                2
              </div>
              <h4 className="font-semibold text-gray-900 text-sm mb-1">Cho phép cài từ nguồn tin cậy</h4>
              <p className="text-xs text-gray-600 leading-relaxed">
                Mở tệp vừa tải; nếu Android hỏi quyền bảo mật, chọn <strong>Cài đặt → Cho phép từ nguồn này</strong> (trình duyệt Chrome / Trình quản lý tệp) rồi bấm <strong>Cài đặt</strong>.
              </p>
            </div>

            <div className="rounded-xl bg-gray-50 p-4 border border-gray-100">
              <div className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#0c4b39] text-white text-xs font-bold mb-2.5">
                3
              </div>
              <h4 className="font-semibold text-gray-900 text-sm mb-1">Mở ứng dụng &amp; sử dụng</h4>
              <p className="text-xs text-gray-600 leading-relaxed">
                Ứng dụng tự động kết nối sẵn máy chủ <code className="font-mono">novacare-health.me</code>. Đăng nhập bằng tài khoản NovaCare và cấp quyền Camera/Micro khi dùng PPG hoặc gọi video.
              </p>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-gray-600">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Dùng iPhone/iOS hoặc máy tính? Bạn vẫn có thể sử dụng đầy đủ đặt lịch, sàng lọc AI và gọi video trực tiếp trên Cổng Web.</span>
            </div>
            <Link
              href="/dat-lich"
              className="inline-flex items-center gap-1 font-semibold text-[#0c4b39] hover:underline shrink-0"
            >
              <span>Đặt lịch trên Web</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
