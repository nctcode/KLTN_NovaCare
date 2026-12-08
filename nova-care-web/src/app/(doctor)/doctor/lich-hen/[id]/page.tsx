'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BrainCircuit, CalendarClock, ClipboardList, Loader2, MapPin, Phone, ShieldAlert, UserRound } from 'lucide-react';
import { doctorPortalService } from '@/services/doctor-portal.service';
import { appointmentService } from '@/services/appointment.service';
import { doctorStatusLabel } from '@/components/doctor/DoctorAppointmentCard';
import { DoctorClinicalResultSection } from '@/components/doctor/DoctorClinicalResultSection';

function valueText(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Chưa ghi nhận';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return JSON.stringify(value, null, 2);
}

export default function DoctorAppointmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data: appointment, isLoading, isError } = useQuery({ queryKey: ['doctor-appointment', id], queryFn: () => doctorPortalService.getAppointment(id), enabled: !!id });
  const { data: screening, isLoading: screeningLoading } = useQuery({ queryKey: ['doctor-appointment-screening', id], queryFn: () => appointmentService.getScreening(id), enabled: !!appointment?.preExamSession });
  if (isLoading) return <div className="grid min-h-[50vh] place-items-center"><Loader2 className="h-8 w-8 animate-spin text-emerald-700" /></div>;
  if (isError || !appointment) return <div className="space-y-4"><Link href="/doctor/lich-hen" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-700"><ArrowLeft className="h-4 w-4" />Quay lại</Link><div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-800">Lịch hẹn không tồn tại hoặc không thuộc phạm vi được phân công.</div></div>;
  const patient = appointment.patientProfile;
  const start = new Date(appointment.slot.startTime);
  const workplace = appointment.slot.doctorWorkplace;
  return <div className="space-y-6"><Link href="/doctor/lich-hen" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-700"><ArrowLeft className="h-4 w-4" />Danh sách lịch hẹn</Link>
    <div className="rounded-2xl border border-slate-200 bg-white p-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">{doctorStatusLabel[appointment.status] || appointment.status}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">#{appointment.bookingCode}</span></div><h1 className="mt-4 text-2xl font-black">{patient.fullName}</h1><p className="mt-1 text-sm text-slate-500">{appointment.reason || appointment.medicalService?.name || 'Lịch khám'}</p></div><div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-600"><p className="flex items-center gap-2 font-bold text-slate-900"><CalendarClock className="h-4 w-4 text-emerald-700" />{start.toLocaleString('vi-VN')}</p><p className="mt-2 flex items-center gap-2"><MapPin className="h-4 w-4 text-emerald-700" />{workplace.hospital.name} · {workplace.branch?.name || 'Cơ sở chính'}{appointment.slot.roomSession?.room ? ` · ${appointment.slot.roomSession.room.name}` : ''}</p></div></div></div>
    <div className="grid gap-6 xl:grid-cols-2"><section className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="flex items-center gap-2 text-lg font-black"><UserRound className="h-5 w-5 text-emerald-700" />Thông tin bệnh nhân</h2><dl className="mt-5 grid gap-4 sm:grid-cols-2">{[['Họ tên', patient.fullName], ['Điện thoại', patient.phone], ['Ngày sinh', patient.dateOfBirth ? new Date(patient.dateOfBirth).toLocaleDateString('vi-VN') : null], ['Giới tính', patient.gender], ['CCCD/Định danh', patient.identityNumber], ['Địa chỉ', patient.address]].map(([label, value]) => <div key={label as string} className="rounded-xl bg-slate-50 p-3"><dt className="text-[11px] font-bold uppercase text-slate-400">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{valueText(value)}</dd></div>)}</dl></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="flex items-center gap-2 text-lg font-black"><ClipboardList className="h-5 w-5 text-emerald-700" />Thông tin lịch hẹn</h2><dl className="mt-5 space-y-3 text-sm"><div><dt className="text-xs font-bold text-slate-400">Dịch vụ</dt><dd className="mt-1 font-semibold">{appointment.medicalService?.name || 'Khám theo bác sĩ'}</dd></div><div><dt className="text-xs font-bold text-slate-400">Lý do khám</dt><dd className="mt-1 whitespace-pre-wrap font-semibold">{valueText(appointment.reason)}</dd></div><div><dt className="text-xs font-bold text-slate-400">Triệu chứng khai báo</dt><dd className="mt-1 whitespace-pre-wrap font-semibold">{valueText(appointment.symptoms)}</dd></div><div><dt className="text-xs font-bold text-slate-400">Check-in</dt><dd className="mt-1 font-semibold">{appointment.checkInAt ? new Date(appointment.checkInAt).toLocaleString('vi-VN') : 'Chưa check-in'}</dd></div></dl></section></div>
    <section className="rounded-2xl border border-amber-200 bg-white p-6"><div className="flex items-start gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-700"><BrainCircuit className="h-5 w-5" /></span><div><h2 className="text-lg font-black">Sàng lọc tiền khám AI</h2><p className="mt-1 text-xs text-amber-800">Thông tin tham khảo trước khám, không thay thế đánh giá lâm sàng hoặc chẩn đoán của bác sĩ.</p></div></div>{!appointment.preExamSession ? <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Bệnh nhân chưa có phiếu sàng lọc gắn với lịch hẹn.</p> : screeningLoading ? <Loader2 className="mx-auto mt-6 h-6 w-6 animate-spin text-amber-700" /> : screening ? <div className="mt-5 space-y-4"><div className="flex flex-wrap gap-2"><span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800"><ShieldAlert className="h-3.5 w-3.5" />Mức nguy cơ: {screening.riskLevel || 'Chưa phân loại'}</span></div><div className="grid gap-4 lg:grid-cols-2"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-400">Khuyến nghị AI</p><pre className="mt-2 whitespace-pre-wrap break-words font-sans text-sm text-slate-700">{valueText(screening.recommendations)}</pre></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-400">Câu hỏi và câu trả lời</p><div className="mt-3 space-y-3">{screening.questions?.map((item: any, index: number) => <div key={item.id || index}><p className="text-xs font-bold text-slate-700">{index + 1}. {item.question || item.questionText}</p><p className="mt-1 text-sm text-slate-600">{valueText(item.answer)}</p></div>) || <p className="text-sm text-slate-500">Không có dữ liệu câu hỏi.</p>}</div></div></div></div> : <p className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">Không thể tải phiếu sàng lọc.</p>}</section>
    <DoctorClinicalResultSection
      appointment={appointment}
      screening={screening}
      onPublished={() => {
        queryClient.invalidateQueries({ queryKey: ['doctor-appointment', id] });
        queryClient.invalidateQueries({ queryKey: ['doctor-appointments'] });
      }}
    />
  </div>;
}
