'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Calendar, Clock, MapPin, User, ChevronRight, CheckCircle2, AlertCircle, XCircle, Loader2, FileText, Ban, Star, Building2, Video, BriefcaseMedical, Moon, Stethoscope } from 'lucide-react';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { Appointment } from '@/types/appointment.types';
import { appointmentService } from '@/services/appointment.service';
import { reviewService } from '@/services/review.service';
import { ReviewModal } from '@/components/reviews/ReviewModal';
import { ReviewTargetType } from '@/types/review.types';
import { toast } from 'sonner';
import { VietnamEMRModal, MedicalEncounterData } from '@/components/emr/VietnamEMRModal';

const statusConfig: Record<string, { label: string; style: string; icon: React.ReactNode }> = {
  PENDING: { label: 'Chờ xác nhận', style: 'bg-amber-50 text-amber-700 border-amber-200/80', icon: <Clock className="w-3 h-3" /> },
  AWAITING_PAYMENT: { label: 'Chờ thanh toán', style: 'bg-amber-50 text-amber-700 border-amber-200/80', icon: <AlertCircle className="w-3 h-3" /> },
  CONFIRMED: { label: 'Đã xác nhận', style: 'bg-emerald-50 text-emerald-700 border-emerald-200/80', icon: <CheckCircle2 className="w-3 h-3" /> },
  PAID: { label: 'Đã thanh toán', style: 'bg-emerald-50 text-emerald-700 border-emerald-200/80', icon: <CheckCircle2 className="w-3 h-3" /> },
  COMPLETED: { label: 'Đã hoàn thành', style: 'bg-slate-100 text-slate-700 border-slate-200', icon: <CheckCircle2 className="w-3 h-3" /> },
  CANCELLED: { label: 'Đã hủy', style: 'bg-red-50 text-red-700 border-red-200', icon: <XCircle className="w-3 h-3" /> },
  EXPIRED: { label: 'Đã hết hạn', style: 'bg-slate-100 text-slate-600 border-slate-200', icon: <XCircle className="w-3 h-3" /> },
  NO_SHOW: { label: 'Không đến khám', style: 'bg-red-50 text-red-700 border-red-200', icon: <XCircle className="w-3 h-3" /> },
};

function getBookingModeBadge(appointment: Appointment) {
  const mode = String((appointment as any).serviceBookingMode || '').toUpperCase();
  const serviceName = String(appointment.medicalService?.name || '').toLowerCase();

  if (mode === 'ONLINE' || (appointment as any).isVideoConsultation === true) {
    return {
      label: 'Tư vấn Video',
      style: 'bg-purple-50 text-purple-700 border-purple-200/80',
      icon: <Video className="w-3 h-3" />,
    };
  }
  if (mode === 'AFTER_HOURS' || serviceName.includes('ngoài giờ')) {
    return {
      label: 'Khám ngoài giờ',
      style: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
      icon: <Moon className="w-3 h-3" />,
    };
  }
  if (mode === 'SERVICE' || (!!appointment.medicalServiceId && mode !== 'DOCTOR')) {
    return {
      label: 'Khám dịch vụ',
      style: 'bg-teal-50 text-teal-700 border-teal-200/80',
      icon: <BriefcaseMedical className="w-3 h-3" />,
    };
  }
  return {
    label: 'Khám theo bác sĩ',
    style: 'bg-sky-50 text-sky-700 border-sky-200/80',
    icon: <Stethoscope className="w-3 h-3" />,
  };
}

export function AppointmentCard({ appointment }: { appointment: Appointment }) {
  const queryClient = useQueryClient();
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Bệnh nhân thay đổi kế hoạch');

  const [isEMRModalOpen, setIsEMRModalOpen] = useState(false);
  const [activeEncounter, setActiveEncounter] = useState<MedicalEncounterData | null>(null);

  // Review states
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewTargetType, setReviewTargetType] = useState<ReviewTargetType>('DOCTOR');
  const [reviewTargetName, setReviewTargetName] = useState('');
  const [reviewTargetSubtitle, setReviewTargetSubtitle] = useState('');
  const [existingReviewData, setExistingReviewData] = useState<any>(null);

  const isCompleted = appointment.status === 'COMPLETED';

  const { data: eligibility, refetch: refetchEligibility } = useQuery({
    queryKey: ['review-eligibility', appointment.id],
    queryFn: () => reviewService.getEligibility(appointment.id),
    enabled: isCompleted,
  });

  const handleOpenDoctorReview = () => {
    const doc = appointment.slot?.doctorWorkplace?.doctor;
    setReviewTargetType('DOCTOR');
    setReviewTargetName(doc ? `${doc.title ? doc.title + ' ' : ''}${doc.fullName}` : 'Bác sĩ phụ trách');
    setReviewTargetSubtitle(appointment.slot?.doctorWorkplace?.specialty?.name || 'Khám chuyên khoa');
    setExistingReviewData(eligibility?.doctorReview || null);
    setReviewModalOpen(true);
  };

  const handleOpenHospitalReview = () => {
    const hosp = appointment.slot?.doctorWorkplace?.hospital;
    setReviewTargetType('HOSPITAL');
    setReviewTargetName(hosp?.name || 'Cơ sở y tế');
    setReviewTargetSubtitle(hosp?.address || '');
    setExistingReviewData(eligibility?.hospitalReview || null);
    setReviewModalOpen(true);
  };

  const status = statusConfig[appointment.status] || { label: appointment.status, style: 'bg-slate-100 text-slate-700 border-slate-200', icon: null };
  const bookingModeBadge = getBookingModeBadge(appointment);
  const startTime = appointment.slot?.startTime ? new Date(appointment.slot.startTime) : null;

  const handleCancelAppointment = async () => {
    setIsCancelling(true);
    try {
      await appointmentService.cancel(appointment.id, { reason: cancelReason });
      toast.success('Hủy lịch khám thành công', {
        description: 'Lịch khám đã được chuyển sang danh sách Đã hủy.',
      });
      setShowCancelModal(false);
      queryClient.invalidateQueries({ queryKey: ['appointments-upcoming'] });
      queryClient.invalidateQueries({ queryKey: ['appointments-history'] });
      queryClient.invalidateQueries({ queryKey: ['user-all-appointments-so-suc-khoe'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể hủy lịch khám');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleOpenEMR = () => {
    if (appointment.medicalEncounter) {
      setActiveEncounter({
        ...appointment.medicalEncounter,
        hospital: appointment.slot?.doctorWorkplace?.hospital,
        patientProfile: appointment.patientProfile,
      });
      setIsEMRModalOpen(true);
    }
  };

  const isCancellable = ['PENDING', 'AWAITING_PAYMENT', 'CONFIRMED', 'PAID'].includes(appointment.status);

  return (
    <>
      <Card className="bg-white border border-slate-200/80 shadow-xs hover:border-slate-300 hover:shadow-sm transition-all duration-200">
        <CardContent className="p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="space-y-2.5 flex-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded-md">
                Mã: {appointment.bookingCode}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${bookingModeBadge.style}`}>
                {bookingModeBadge.icon}
                {bookingModeBadge.label}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${status.style}`}>
                {status.icon}
                {status.label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-y-1.5 gap-x-4 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">Bác sĩ: <strong className="text-slate-800">{appointment.slot?.doctorWorkplace?.doctor?.fullName || 'Bác sĩ phụ trách'}</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>Ngày khám: <strong className="text-slate-800">{startTime ? format(startTime, 'dd/MM/yyyy', { locale: vi }) : '---'}</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>Giờ khám: <strong className="text-slate-800">{startTime ? format(startTime, 'HH:mm', { locale: vi }) : '---'}</strong></span>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{appointment.slot?.doctorWorkplace?.hospital?.name || 'Cơ sở khám y tế'}</span>
              </div>
              {appointment.medicalService?.name && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                  <FileText className="h-3 w-3 text-slate-500 shrink-0" />
                  {appointment.medicalService.name}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 w-full md:w-auto border-t md:border-t-0 pt-3 md:pt-0 border-slate-100 justify-between md:justify-end shrink-0">
            <div className="text-left md:text-right">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Chi phí</p>
              <p className="font-bold text-slate-900 text-sm sm:text-base">
                {appointment.totalPrice?.toLocaleString() || 0}đ
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              {isCancellable && (
                <Button
                  onClick={() => setShowCancelModal(true)}
                  size="sm"
                  variant="outline"
                  className="border-red-200 hover:bg-red-50 text-red-600 font-semibold text-xs gap-1 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Hủy lịch
                </Button>
              )}

              {(appointment.status === 'COMPLETED' || appointment.medicalEncounter) && (
                <Button
                  onClick={handleOpenEMR}
                  size="sm"
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs gap-1 shadow-xs cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Xem bệnh án EMR
                </Button>
              )}

              {isCompleted && (
                <>
                  <Button
                    onClick={handleOpenDoctorReview}
                    size="sm"
                    variant="outline"
                    className={`text-xs font-bold gap-1 cursor-pointer rounded-xl border ${
                      eligibility?.doctorReview
                        ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-slate-300 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {eligibility?.doctorReview
                      ? `Đã đánh giá BS (${eligibility.doctorReview.rating}★)`
                      : 'Đánh giá Bác sĩ'}
                  </Button>

                  <Button
                    onClick={handleOpenHospitalReview}
                    size="sm"
                    variant="outline"
                    className={`text-xs font-bold gap-1 cursor-pointer rounded-xl border ${
                      eligibility?.hospitalReview
                        ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
                        : 'border-slate-300 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 text-[#0c4b39]" />
                    {eligibility?.hospitalReview
                      ? `Đã đánh giá Viện (${eligibility.hospitalReview.rating}★)`
                      : 'Đánh giá Cơ sở'}
                  </Button>
                </>
              )}

              <Button asChild size="sm" className="bg-slate-900 hover:bg-slate-800 text-white text-xs gap-1">
                <Link href={`/lich-kham/${appointment.id}`}>
                  Chi tiết
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Review Modal */}
      {isCompleted && (
        <ReviewModal
          isOpen={reviewModalOpen}
          onClose={() => setReviewModalOpen(false)}
          onSuccess={() => {
            refetchEligibility();
            queryClient.invalidateQueries({ queryKey: ['review-eligibility', appointment.id] });
          }}
          appointmentId={appointment.id}
          bookingCode={appointment.bookingCode}
          targetType={reviewTargetType}
          targetName={reviewTargetName}
          targetSubtitle={reviewTargetSubtitle}
          existingReview={existingReviewData}
        />
      )}

      {/* Cancel Confirmation Dialog */}
      <Dialog open={showCancelModal} onOpenChange={setShowCancelModal}>
        <DialogContent className="border-slate-200">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">Xác nhận hủy lịch khám</DialogTitle>
            <DialogDescription className="text-xs text-slate-500 pt-1">
              Bạn có chắc chắn muốn hủy phiếu khám mã <strong className="font-mono text-slate-900 font-bold">{appointment.bookingCode}</strong> không?
              Lịch khám sau khi hủy sẽ được lưu giữ tại mục <strong>"Đã hủy"</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <label className="text-xs font-bold text-slate-900">Lý do hủy lịch:</label>
            <input
              type="text"
              className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-slate-900 text-slate-900"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Nhập lý do..."
            />
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowCancelModal(false)} disabled={isCancelling} className="font-semibold">
              Quay lại
            </Button>
            <Button variant="destructive" size="sm" onClick={handleCancelAppointment} disabled={isCancelling} className="font-semibold gap-1.5">
              {isCancelling ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Đang hủy...
                </>
              ) : (
                'Xác nhận hủy'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Vietnam Official EMR Full Dialog */}
      <VietnamEMRModal
        isOpen={isEMRModalOpen}
        onClose={() => setIsEMRModalOpen(false)}
        encounter={activeEncounter}
      />
    </>
  );
}
