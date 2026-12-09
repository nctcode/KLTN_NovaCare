'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  BriefcaseMedical,
  Building2,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Moon,
  Search,
  Stethoscope,
  Sun,
  Sunset,
  UserRound,
} from 'lucide-react';
import { afterHoursService } from '@/services/after-hours.service';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Hospital, Specialty, Doctor, MedicalService } from '@/types';
import { ClinicRoom } from './RoomSelectModal';
import { toast } from 'sonner';

export interface RoomServiceBookingStepProps {
  mode: 'SERVICE' | 'AFTER_HOURS';
  hospital: Hospital;
  selectedSpecialty: Specialty | null;
  setSelectedSpecialty: (value: Specialty | null) => void;
  selectedRoom: ClinicRoom | null;
  setSelectedRoom: (value: ClinicRoom | null) => void;
  setSelectedDoctor: (value: Doctor | null) => void;
  selectedService: MedicalService | null;
  setSelectedService: (value: MedicalService | null) => void;
  selectedDate: string;
  setSelectedDate: (value: string) => void;
  selectedSlotId: string | null;
  setSelectedSlotId: (value: string | null) => void;
  selectedSlotTime: string;
  setSelectedSlotTime: (value: string) => void;
  onNext: () => void;
}

const currency = (value: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

const vnDateKey = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso));

const vnHour = (iso: string) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
  return Number(parts);
};

const formatDateChip = (dateKey: string) => {
  const todayKey = vnDateKey(new Date().toISOString());
  const tomorrowKey = vnDateKey(new Date(Date.now() + 86_400_000).toISOString());
  const [, mm, dd] = dateKey.split('-');
  const displayDateFormatted = `(${dd}/${mm})`;

  let dayOfWeekStr = '';
  if (dateKey === todayKey) {
    dayOfWeekStr = 'Hôm nay';
  } else if (dateKey === tomorrowKey) {
    dayOfWeekStr = 'Ngày mai';
  } else {
    const dayNum = new Date(`${dateKey}T12:00:00+07:00`).getUTCDay();
    dayOfWeekStr = dayNum === 0 ? 'Chủ nhật' : `Thứ ${dayNum + 1}`;
  }
  return { dateKey, displayDateFormatted, dayOfWeekStr };
};

const timeLabel = (start: string, end: string) =>
  `${new Date(start).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  })} – ${new Date(end).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  })}`;

export function RoomServiceBookingStep({
  mode,
  hospital,
  selectedSpecialty,
  setSelectedSpecialty,
  selectedRoom,
  setSelectedRoom,
  setSelectedDoctor,
  selectedService,
  setSelectedService,
  selectedDate,
  setSelectedDate,
  selectedSlotId,
  setSelectedSlotId,
  selectedSlotTime,
  setSelectedSlotTime,
  onNext,
}: RoomServiceBookingStepProps) {
  const isAfterHours = mode === 'AFTER_HOURS';

  const [isSpecModalOpen, setIsSpecModalOpen] = useState(false);
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [specSearch, setSpecSearch] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');
  const [roomSearch, setRoomSearch] = useState('');
  const [timeSession, setTimeSession] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');

  const {
    data: rawSessions = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['clinic-room-catalog', hospital.id, mode],
    queryFn: () => afterHoursService.getCatalog(hospital.id, mode),
  });

  const sessions = useMemo(() => {
    return (rawSessions as any[]).filter((session) => {
      const slot = session?.slot;
      if (!slot) return false;
      if (typeof slot.capacity === 'number' && typeof slot.bookedCount === 'number') {
        if (slot.capacity - slot.bookedCount <= 0) return false;
      }
      if (!isAfterHours) {
        const serviceName = String(session?.service?.name || '')
          .trim()
          .toLowerCase();
        if (serviceName === 'khám dịch vụ ngoài giờ') return false;
      }
      return true;
    });
  }, [rawSessions, isAfterHours]);

  const specialties = useMemo(() => {
    const map = new Map<string, Specialty>();
    for (const item of sessions) {
      const spec = item?.service?.specialty;
      if (spec?.id && !map.has(spec.id)) {
        map.set(spec.id, spec);
      }
    }
    return Array.from(map.values());
  }, [sessions]);

  const specialtySessions = useMemo(() => {
    if (!selectedSpecialty?.id) return [];
    return sessions.filter(
      (item: any) => (item?.service?.specialty?.id || item?.room?.specialtyId) === selectedSpecialty.id
    );
  }, [sessions, selectedSpecialty?.id]);

  const services = useMemo(() => {
    const map = new Map<string, MedicalService>();
    for (const item of specialtySessions) {
      const srv = item?.service;
      if (srv?.id && !map.has(srv.id)) {
        map.set(srv.id, srv);
      }
    }
    return Array.from(map.values());
  }, [specialtySessions]);

  const serviceSessions = useMemo(() => {
    if (!selectedService?.id) return [];
    return specialtySessions.filter((item: any) => item?.service?.id === selectedService.id);
  }, [specialtySessions, selectedService?.id]);

  const rooms = useMemo(() => {
    const map = new Map<string, { room: any; remainingSlots: number }>();
    for (const item of serviceSessions) {
      const room = item?.room;
      if (!room?.id) continue;
      const slot = item?.slot;
      const remaining =
        typeof slot?.capacity === 'number' && typeof slot?.bookedCount === 'number'
          ? Math.max(0, slot.capacity - slot.bookedCount)
          : 1;
      const existing = map.get(room.id);
      if (existing) {
        existing.remainingSlots += remaining;
      } else {
        map.set(room.id, { room, remainingSlots: remaining });
      }
    }
    return Array.from(map.values());
  }, [serviceSessions]);

  const roomSessions = useMemo(() => {
    if (!selectedRoom?.id) return [];
    return serviceSessions.filter((item: any) => item?.room?.id === selectedRoom.id);
  }, [serviceSessions, selectedRoom?.id]);

  const dates = useMemo(() => {
    const set = new Set<string>();
    for (const item of roomSessions) {
      if (item?.slot?.startTime) {
        set.add(vnDateKey(item.slot.startTime));
      }
    }
    return Array.from(set).sort();
  }, [roomSessions]);

  const timeSessions = useMemo(() => {
    if (!selectedDate) return [];
    return roomSessions.filter(
      (item: any) => item?.slot?.startTime && vnDateKey(item.slot.startTime) === selectedDate
    );
  }, [roomSessions, selectedDate]);

  const filteredTimeSessions = useMemo(() => {
    return timeSessions.filter((session: any) => {
      if (timeSession === 'all') return true;
      const h = vnHour(session.slot.startTime);
      if (timeSession === 'morning') return h < 12;
      if (timeSession === 'afternoon') return h >= 12 && h < 17;
      return h >= 17;
    });
  }, [timeSessions, timeSession]);

  // Auto-select single specialty if available
  const selectedSpecialtyId = selectedSpecialty?.id || null;
  useEffect(() => {
    if (specialties.length === 1 && !selectedSpecialtyId) {
      setSelectedSpecialty(specialties[0]);
    }
  }, [specialties, selectedSpecialtyId, setSelectedSpecialty]);

  // Synchronize selected service cleanly for AFTER_HOURS and SERVICE modes
  const selectedServiceId = selectedService?.id || null;
  useEffect(() => {
    if (!selectedSpecialtyId) return;
    if (isAfterHours) {
      const firstService = services[0];
      if (firstService && selectedServiceId !== firstService.id) {
        setSelectedService(firstService);
      }
    } else if (selectedServiceId && !services.some((s) => s.id === selectedServiceId)) {
      setSelectedService(null);
      setSelectedRoom(null);
      setSelectedDoctor(null);
      setSelectedDate('');
      setSelectedSlotId(null);
      setSelectedSlotTime('');
    }
  }, [
    isAfterHours,
    selectedSpecialtyId,
    services,
    selectedServiceId,
    setSelectedService,
    setSelectedRoom,
    setSelectedDoctor,
    setSelectedDate,
    setSelectedSlotId,
    setSelectedSlotTime,
  ]);

  const selectSpecialty = (item: Specialty) => {
    setSelectedSpecialty(item);
    setSelectedService(null);
    setSelectedRoom(null);
    setSelectedDoctor(null);
    setSelectedDate('');
    setSelectedSlotId(null);
    setSelectedSlotTime('');
  };

  const selectService = (srv: MedicalService) => {
    setSelectedService(srv);
    setSelectedRoom(null);
    setSelectedDoctor(null);
    setSelectedDate('');
    setSelectedSlotId(null);
    setSelectedSlotTime('');
  };

  const selectRoom = (room: any) => {
    setSelectedRoom({
      id: room.id,
      roomNumber: room.code,
      name: room.name,
      floor: '',
      zone: '',
      specialtyId: room.specialtyId,
      status: 'AVAILABLE',
      capacityPerSession: 1,
    });
    setSelectedDoctor(null);
    setSelectedDate('');
    setSelectedSlotId(null);
    setSelectedSlotTime('');
  };

  const selectDate = (date: string) => {
    setSelectedDate(date);
    setSelectedSlotId(null);
    setSelectedSlotTime('');
    setSelectedDoctor(null);
    setTimeSession('all');
  };

  const selectSlot = (session: any) => {
    setSelectedSlotId(session.slot.id);
    setSelectedSlotTime(timeLabel(session.slot.startTime, session.slot.endTime));
    setSelectedDoctor(session.slot.doctorWorkplace?.doctor || null);
  };

  if (isLoading) {
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (isError) {
    const status = (error as any)?.response?.status;
    if (status === 401) {
      return (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center space-y-3">
          <p className="font-semibold text-slate-800">
            Vui lòng đăng nhập để xem lịch khám và đặt phòng khám tại cơ sở.
          </p>
          <Button asChild className="bg-[#0c4b39] hover:bg-[#09392b]">
            <Link href="/dang-nhap">Đăng nhập ngay</Link>
          </Button>
        </div>
      );
    }
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">
          {isAfterHours
            ? 'Không thể tải lịch khám ngoài giờ.'
            : 'Không thể tải danh mục lịch khám dịch vụ.'}
        </p>
        <Button className="mt-3 bg-[#0c4b39] hover:bg-[#09392b]" onClick={() => refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }

  if (!sessions.length) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <CalendarIcon className="mx-auto h-10 w-10 text-slate-300" />
        <h3 className="mt-3 font-bold text-slate-900">
          {isAfterHours
            ? 'Cơ sở chưa có lịch khám ngoài giờ còn chỗ'
            : 'Cơ sở chưa có lịch khám dịch vụ còn chỗ'}
        </h3>
        <p className="mt-1 text-sm text-slate-500">Vui lòng chọn cơ sở hoặc hình thức khác.</p>
      </div>
    );
  }

  const filteredSpecialties = specialties.filter((s) =>
    s.name.toLowerCase().includes(specSearch.toLowerCase())
  );
  const filteredServices = services.filter(
    (s) =>
      s.name.toLowerCase().includes(serviceSearch.toLowerCase()) ||
      (s.description && s.description.toLowerCase().includes(serviceSearch.toLowerCase()))
  );
  const filteredRooms = rooms.filter(
    ({ room }) =>
      String(room.code || '').toLowerCase().includes(roomSearch.toLowerCase()) ||
      String(room.name || '').toLowerCase().includes(roomSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-[#0c4b39] to-emerald-900 text-white rounded-3xl p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-bold border border-white/10">
            {isAfterHours ? <Moon className="w-3.5 h-3.5" /> : <BriefcaseMedical className="w-3.5 h-3.5" />}
            <span>Bước 1 / 4 • {isAfterHours ? 'Hình thức Khám Ngoài Giờ' : 'Hình thức Khám Dịch Vụ'}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight">
            {isAfterHours ? 'Chọn Chuyên Khoa, Phòng & Lịch Cuối Tuần' : 'Chọn Chuyên Khoa, Dịch Vụ & Phòng Khám'}
          </h2>
          <p className="text-xs text-emerald-100/80 font-medium">
            {isAfterHours
              ? `Áp dụng Thứ bảy & Chủ nhật · Mức phí cố định ${currency(270000)}`
              : 'Lựa chọn chuyên khoa, gói dịch vụ, phòng khám thực tế và khung giờ phù hợp'}
          </p>
        </div>

        <div className="text-xs font-semibold bg-white/10 border border-white/15 rounded-2xl px-4 py-2.5 text-emerald-100 flex items-center gap-2 shrink-0">
          <Building2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>Cơ sở: <strong className="text-white">{hospital.name}</strong></span>
        </div>
      </div>

      {/* Top 3-Column Selection Grid matching Step1BookingInfo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. CHUYÊN KHOA */}
        <Card
          onClick={() => setIsSpecModalOpen(true)}
          className={`border-2 transition-all cursor-pointer rounded-3xl p-5 hover:shadow-md ${
            selectedSpecialty
              ? 'bg-emerald-50/70 border-[#0c4b39]'
              : 'bg-white border-dashed border-slate-300 hover:border-[#0c4b39]'
          }`}
        >
          <CardContent className="p-0 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0c4b39] bg-emerald-100/70 px-2.5 py-1 rounded-md">
                1. Chuyên khoa
              </span>
              {selectedSpecialty && <CheckCircle2 className="w-5 h-5 text-[#0c4b39]" />}
            </div>

            {selectedSpecialty ? (
              <div className="space-y-1">
                <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                  <Stethoscope className="w-5 h-5 text-[#0c4b39] shrink-0" />
                  <span className="truncate">{selectedSpecialty.name}</span>
                </h4>
                <p className="text-xs text-slate-500 line-clamp-2 font-medium">
                  {(selectedSpecialty as any).description || `Chuyên khoa khám chữa bệnh ${selectedSpecialty.name}`}
                </p>
              </div>
            ) : (
              <div className="py-2 text-center space-y-1">
                <Stethoscope className="w-8 h-8 text-slate-400 mx-auto mb-1" />
                <p className="text-xs font-bold text-slate-700">Chọn Chuyên Khoa</p>
                <p className="text-[11px] text-slate-400 font-medium">{specialties.length} chuyên khoa đang mở lịch</p>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full text-xs font-bold rounded-xl border-slate-300 text-slate-800 hover:bg-[#0c4b39] hover:text-white"
            >
              {selectedSpecialty ? 'Thay đổi' : 'Chọn chuyên khoa'}
            </Button>
          </CardContent>
        </Card>

        {/* 2. DỊCH VỤ */}
        <Card
          onClick={() => {
            if (isAfterHours) return;
            if (!selectedSpecialty) {
              toast.info('Vui lòng chọn Chuyên khoa trước!');
              setIsSpecModalOpen(true);
            } else {
              setIsServiceModalOpen(true);
            }
          }}
          className={`border-2 transition-all rounded-3xl p-5 ${
            isAfterHours
              ? 'cursor-default bg-emerald-50/70 border-[#0c4b39]'
              : `cursor-pointer hover:shadow-md ${
                  selectedService
                    ? 'bg-emerald-50/70 border-[#0c4b39]'
                    : 'bg-white border-dashed border-slate-300 hover:border-[#0c4b39]'
                }`
          }`}
        >
          <CardContent className="p-0 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0c4b39] bg-emerald-100/70 px-2.5 py-1 rounded-md">
                2. Dịch vụ
              </span>
              {(isAfterHours ? !!selectedSpecialty : !!selectedService) && (
                <CheckCircle2 className="w-5 h-5 text-[#0c4b39]" />
              )}
            </div>

            {isAfterHours ? (
              <div className="space-y-1">
                <h4 className="font-black text-slate-900 text-base flex items-center gap-2 truncate">
                  <Moon className="w-5 h-5 text-[#0c4b39] shrink-0" />
                  <span className="truncate">{selectedService?.name || 'Khám dịch vụ ngoài giờ'}</span>
                </h4>
                <p className="text-xs text-[#0c4b39] font-bold">
                  Chi phí: {currency(270000)}
                </p>
                <p className="text-[11px] text-slate-500 font-medium">Thứ 7 & Chủ nhật · 60 phút</p>
              </div>
            ) : selectedService ? (
              <div className="space-y-1">
                <h4 className="font-black text-slate-900 text-base flex items-center gap-2 truncate">
                  <FileText className="w-5 h-5 text-[#0c4b39] shrink-0" />
                  <span className="truncate">{selectedService.name}</span>
                </h4>
                <p className="text-xs text-[#0c4b39] font-bold">
                  Chi phí: {currency(Number(selectedService.price || 0))}
                </p>
              </div>
            ) : (
              <div className="py-2 text-center space-y-1">
                <FileText className="w-8 h-8 text-slate-400 mx-auto mb-1" />
                <p className="text-xs font-bold text-slate-700">Chọn Dịch Vụ Khám</p>
                <p className="text-[11px] text-slate-400 font-medium">
                  {selectedSpecialty ? `${services.length} dịch vụ khả dụng` : 'Chọn chuyên khoa trước'}
                </p>
              </div>
            )}

            {isAfterHours ? (
              <div className="w-full py-1.5 text-center text-xs font-bold rounded-xl border border-emerald-200 bg-white/80 text-[#0c4b39]">
                Cố định ngoài giờ
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full text-xs font-bold rounded-xl border-slate-300 text-slate-800 hover:bg-[#0c4b39] hover:text-white"
              >
                {selectedService ? 'Thay đổi dịch vụ' : 'Chọn dịch vụ ngay'}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* 3. PHÒNG KHÁM */}
        <Card
          onClick={() => {
            if (!selectedSpecialty) {
              toast.info('Vui lòng chọn Chuyên khoa trước!');
              setIsSpecModalOpen(true);
            } else if (!selectedService) {
              toast.info('Vui lòng chọn Dịch vụ trước!');
              setIsServiceModalOpen(true);
            } else {
              setIsRoomModalOpen(true);
            }
          }}
          className={`border-2 transition-all cursor-pointer rounded-3xl p-5 hover:shadow-md ${
            selectedRoom
              ? 'bg-emerald-50/70 border-[#0c4b39]'
              : 'bg-white border-dashed border-slate-300 hover:border-[#0c4b39]'
          }`}
        >
          <CardContent className="p-0 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0c4b39] bg-emerald-100/70 px-2.5 py-1 rounded-md">
                3. Phòng khám
              </span>
              {selectedRoom && <CheckCircle2 className="w-5 h-5 text-[#0c4b39]" />}
            </div>

            {selectedRoom ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge className="bg-[#0c4b39] text-white font-black text-xs px-2 py-0.5 shrink-0">
                    {selectedRoom.roomNumber}
                  </Badge>
                  <h4 className="font-black text-slate-900 text-sm truncate">{selectedRoom.name}</h4>
                </div>
                <p className="text-xs text-[#0c4b39] font-bold">
                  Phòng khám chính thức tại cơ sở
                </p>
              </div>
            ) : (
              <div className="py-2 text-center space-y-1">
                <Building2 className="w-8 h-8 text-slate-400 mx-auto mb-1" />
                <p className="text-xs font-bold text-slate-700">Chọn Phòng Khám</p>
                <p className="text-[11px] text-slate-400 font-medium">
                  {selectedService ? `${rooms.length} phòng đang mở lịch` : 'Chọn dịch vụ trước'}
                </p>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full text-xs font-bold rounded-xl border-slate-300 text-slate-800 hover:bg-[#0c4b39] hover:text-white"
            >
              {selectedRoom ? 'Thay đổi phòng' : 'Chọn phòng khám'}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* 4. CHỌN NGÀY KHÁM */}
      {selectedRoom && (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-base font-black text-slate-950 flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-[#0c4b39]" />
              4. Chọn ngày khám <span className="text-red-500">*</span>
            </h3>
            <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {dates.length} ngày có lịch trống
            </span>
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto pb-2 pt-1 scrollbar-thin scrollbar-thumb-slate-200">
            {dates.map((dateKey) => {
              const info = formatDateChip(dateKey);
              const isSelected = selectedDate === dateKey;
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => selectDate(dateKey)}
                  className={`flex flex-col items-center justify-center py-2.5 px-4 rounded-2xl min-w-[112px] border-2 transition-all cursor-pointer relative shrink-0 ${
                    isSelected
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-md ring-2 ring-emerald-200 font-extrabold'
                      : 'bg-emerald-50/90 border-emerald-300 text-emerald-950 hover:bg-emerald-100 hover:border-emerald-400 font-bold'
                  }`}
                >
                  {!isSelected && (
                    <span className="absolute -top-2.5 bg-emerald-600 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-xs">
                      Có lịch
                    </span>
                  )}
                  <span className={`text-xs font-black tracking-tight ${isSelected ? 'text-white' : 'text-emerald-900'}`}>
                    {info.displayDateFormatted}
                  </span>
                  <span className={`text-[11px] font-bold mt-0.5 ${isSelected ? 'text-emerald-100' : 'text-emerald-700'}`}>
                    {info.dayOfWeekStr}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. CHỌN GIỜ KHÁM THEO BUỔI */}
      {selectedDate && timeSessions.length > 0 && (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 space-y-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <h3 className="text-base font-black text-slate-950 flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#0c4b39]" />
              5. Chọn Giờ Khám Theo Buổi
            </h3>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all', label: 'Tất cả', icon: null },
                { id: 'morning', label: 'Sáng (7h-12h)', icon: Sun },
                { id: 'afternoon', label: 'Chiều (13h-17h)', icon: Sunset },
                { id: 'evening', label: 'Tối (17h-20h)', icon: Moon },
              ].map((s) => {
                const Icon = s.icon;
                const active = timeSession === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setTimeSession(s.id as any)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      active
                        ? 'bg-[#0c4b39] text-white border-[#0c4b39] shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {Icon && <Icon className="w-3.5 h-3.5" />}
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredTimeSessions.length === 0 ? (
            <div className="py-6 text-center text-xs font-semibold text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              Không có ca khám nào trong buổi này. Vui lòng chọn &quot;Tất cả&quot; hoặc buổi khác.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
              {filteredTimeSessions.map((session: any) => {
                const slot = session.slot;
                const isSelected = selectedSlotId === slot.id;
                const remaining =
                  typeof slot.capacity === 'number' && typeof slot.bookedCount === 'number'
                    ? slot.capacity - slot.bookedCount
                    : 1;
                const doctorName = slot.doctorWorkplace?.doctor?.fullName;
                const doctorTitle = slot.doctorWorkplace?.doctor?.title;

                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => selectSlot(session)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                      isSelected
                        ? 'bg-[#0c4b39] border-[#0c4b39] text-white shadow-md'
                        : 'bg-emerald-50/40 border-emerald-200 text-slate-900 hover:border-[#0c4b39] hover:bg-emerald-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black">
                        {timeLabel(slot.startTime, slot.endTime)}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-emerald-200" />}
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        isSelected ? 'text-emerald-100' : 'text-slate-500'
                      }`}
                    >
                      Còn {remaining} chỗ
                    </span>
                    {doctorName && (
                      <span
                        className={`mt-0.5 flex items-center gap-1 text-[11px] font-bold truncate ${
                          isSelected ? 'text-white' : 'text-[#0c4b39]'
                        }`}
                      >
                        <UserRound className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {doctorTitle ? `${doctorTitle} ` : ''}
                          {doctorName}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Footer Next Button */}
      <div className="flex justify-end pt-2">
        <Button
          disabled={!selectedSlotId}
          onClick={onNext}
          className="h-12 rounded-2xl bg-[#0c4b39] px-8 font-bold text-white hover:bg-[#09392b] shadow-md disabled:opacity-50"
        >
          Tiếp tục
        </Button>
      </div>

      {/* MODAL 1: CHỌN CHUYÊN KHOA */}
      <Dialog
        open={isSpecModalOpen}
        onOpenChange={(open) => {
          setIsSpecModalOpen(open);
          if (!open) setSpecSearch('');
        }}
      >
        <DialogContent className="max-w-lg bg-white rounded-3xl p-6 border border-slate-200 shadow-2xl space-y-4">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-[#0c4b39]" />
              Chọn Chuyên Khoa
            </DialogTitle>
            <p className="text-xs text-slate-500 font-medium">
              Các chuyên khoa đang có lịch {isAfterHours ? 'khám ngoài giờ' : 'khám dịch vụ'} tại {hospital.name}
            </p>
          </DialogHeader>

          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              value={specSearch}
              onChange={(e) => setSpecSearch(e.target.value)}
              placeholder="Tìm chuyên khoa..."
              className="pl-10 h-11 bg-slate-50 border-slate-200 rounded-xl text-xs"
            />
          </div>

          <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1">
            {filteredSpecialties.length === 0 ? (
              <p className="py-8 text-center text-xs font-semibold text-slate-500">
                Không tìm thấy chuyên khoa phù hợp
              </p>
            ) : (
              filteredSpecialties.map((item) => {
                const isSelected = selectedSpecialty?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      selectSpecialty(item);
                      setIsSpecModalOpen(false);
                      setSpecSearch('');
                    }}
                    className={`w-full p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-emerald-50 border-[#0c4b39] text-[#0c4b39]'
                        : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-bold text-sm text-slate-900">{item.name}</span>
                    {isSelected && <Check className="w-4 h-4 text-[#0c4b39] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: CHỌN DỊCH VỤ (CHỈ DÀNH CHO SERVICE) */}
      {!isAfterHours && (
        <Dialog
          open={isServiceModalOpen}
          onOpenChange={(open) => {
            setIsServiceModalOpen(open);
            if (!open) setServiceSearch('');
          }}
        >
          <DialogContent className="max-w-xl bg-white rounded-3xl p-6 border border-slate-200 shadow-2xl space-y-4">
            <DialogHeader className="space-y-1">
              <DialogTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#0c4b39]" />
                Chọn Dịch Vụ Khám Y Tế
              </DialogTitle>
              <p className="text-xs text-slate-500 font-medium">
                {selectedSpecialty
                  ? `Dịch vụ thuộc chuyên khoa ${selectedSpecialty.name} tại ${hospital.name}`
                  : hospital.name}
              </p>
            </DialogHeader>

            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                placeholder="Tìm tên dịch vụ..."
                className="pl-10 h-11 bg-slate-50 border-slate-200 rounded-xl text-xs"
              />
            </div>

            <div className="max-h-[380px] overflow-y-auto space-y-3 pr-1">
              {filteredServices.length === 0 ? (
                <p className="py-8 text-center text-xs font-semibold text-slate-500">
                  Không tìm thấy dịch vụ phù hợp
                </p>
              ) : (
                filteredServices.map((srv) => {
                  const isSelected = selectedService?.id === srv.id;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => {
                        selectService(srv);
                        setIsServiceModalOpen(false);
                        setServiceSearch('');
                      }}
                      className={`w-full p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-4 ${
                        isSelected
                          ? 'bg-emerald-50 border-[#0c4b39]'
                          : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <h4 className="font-black text-sm text-slate-900 truncate">{srv.name}</h4>
                        {srv.description && (
                          <p className="text-xs text-slate-500 line-clamp-2">{srv.description}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <span className="text-sm font-black text-amber-600 block">
                          {currency(Number(srv.price || 0))}
                        </span>
                        <span className="inline-block text-[11px] font-bold text-[#0c4b39]">
                          {isSelected ? 'Đã chọn' : 'Chọn dịch vụ'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* MODAL 3: CHỌN PHÒNG KHÁM THẬT */}
      <Dialog
        open={isRoomModalOpen}
        onOpenChange={(open) => {
          setIsRoomModalOpen(open);
          if (!open) setRoomSearch('');
        }}
      >
        <DialogContent className="max-w-xl bg-white rounded-3xl p-6 border border-slate-200 shadow-2xl space-y-4">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#0c4b39]" />
              Chọn Phòng Khám
            </DialogTitle>
            <p className="text-xs text-slate-500 font-medium">
              Danh sách phòng khám thực tế đang mở lịch tại {hospital.name}
            </p>
          </DialogHeader>

          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              value={roomSearch}
              onChange={(e) => setRoomSearch(e.target.value)}
              placeholder="Tìm theo mã phòng hoặc tên phòng..."
              className="pl-10 h-11 bg-slate-50 border-slate-200 rounded-xl text-xs"
            />
          </div>

          <div className="max-h-[380px] overflow-y-auto space-y-3 pr-1">
            {filteredRooms.length === 0 ? (
              <p className="py-8 text-center text-xs font-semibold text-slate-500">
                Không tìm thấy phòng khám phù hợp
              </p>
            ) : (
              filteredRooms.map(({ room, remainingSlots }) => {
                const isSelected = selectedRoom?.id === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => {
                      selectRoom(room);
                      setIsRoomModalOpen(false);
                      setRoomSearch('');
                    }}
                    className={`w-full p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-4 ${
                      isSelected
                        ? 'bg-emerald-50 border-[#0c4b39]'
                        : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge className="bg-[#0c4b39] text-white font-black text-xs px-2 py-0.5 shrink-0">
                          {room.code}
                        </Badge>
                        <h4 className="font-extrabold text-sm text-slate-900 truncate">{room.name}</h4>
                      </div>
                      <p className="text-xs text-slate-500 font-medium">
                        Còn {remainingSlots} lượt trống
                      </p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#0c4b39] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
