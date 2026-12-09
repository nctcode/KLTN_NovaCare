'use client';

import { useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  BriefcaseMedical,
  CalendarDays,
  Check,
  Clock3,
  DoorOpen,
  Loader2,
  Moon,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { afterHoursService } from '@/services/after-hours.service';
import { Button } from '@/components/ui/button';
import { Hospital, Specialty, Doctor, MedicalService } from '@/types';
import { ClinicRoom } from './RoomSelectModal';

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

const dateLabel = (dateKey: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(`${dateKey}T00:00:00+07:00`));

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
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center space-y-3">
          <p className="font-semibold text-slate-800">
            Vui lòng đăng nhập để xem lịch khám và đặt phòng khám tại cơ sở.
          </p>
          <Button asChild className="bg-emerald-700 hover:bg-emerald-800">
            <Link href="/dang-nhap">Đăng nhập ngay</Link>
          </Button>
        </div>
      );
    }
    return (
      <div className="rounded-2xl border p-8 text-center">
        <p>
          {isAfterHours
            ? 'Không thể tải lịch khám ngoài giờ.'
            : 'Không thể tải danh mục lịch khám dịch vụ.'}
        </p>
        <Button className="mt-3" onClick={() => refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }

  if (!sessions.length) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <CalendarDays className="mx-auto h-10 w-10 text-slate-300" />
        <h3 className="mt-3 font-bold">
          {isAfterHours
            ? 'Cơ sở chưa có lịch khám ngoài giờ còn chỗ'
            : 'Cơ sở chưa có lịch khám dịch vụ còn chỗ'}
        </h3>
        <p className="text-sm text-slate-500">Vui lòng chọn cơ sở hoặc hình thức khác.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
        <div className="flex items-center gap-3">
          {isAfterHours ? (
            <Moon className="h-6 w-6 text-emerald-700 shrink-0" />
          ) : (
            <BriefcaseMedical className="h-6 w-6 text-emerald-700 shrink-0" />
          )}
          <div>
            <h2 className="font-bold text-slate-900">
              {isAfterHours ? 'Khám ngoài giờ' : 'Khám dịch vụ'}
            </h2>
            <p className="text-sm text-emerald-800">
              {isAfterHours
                ? `${hospital.name} · Thứ bảy và chủ nhật · ${currency(270000)}`
                : `${hospital.name} · Chọn chuyên khoa, dịch vụ, phòng khám và khung giờ thực tế tại cơ sở`}
            </p>
          </div>
        </div>
      </div>

      {/* 1. Chuyên khoa */}
      <Choice title="1. Chọn chuyên khoa" icon={<Stethoscope className="h-5 w-5" />}>
        {specialties.map((item) => (
          <ChoiceButton
            key={item.id}
            selected={selectedSpecialty?.id === item.id}
            onClick={() => selectSpecialty(item)}
          >
            {item.name}
          </ChoiceButton>
        ))}
      </Choice>

      {/* 2. Dịch vụ */}
      {selectedSpecialty && (
        <Choice
          title={isAfterHours ? '2. Dịch vụ' : '2. Chọn dịch vụ'}
          icon={
            isAfterHours ? (
              <Moon className="h-5 w-5" />
            ) : (
              <BriefcaseMedical className="h-5 w-5" />
            )
          }
        >
          {isAfterHours ? (
            <ChoiceButton selected>
              {selectedService?.name || 'Khám dịch vụ ngoài giờ'}
              <span className="block text-xs font-normal text-slate-500">
                Giá chung: {currency(270000)}
              </span>
            </ChoiceButton>
          ) : (
            services.map((srv) => (
              <ChoiceButton
                key={srv.id}
                selected={selectedService?.id === srv.id}
                onClick={() => selectService(srv)}
              >
                <span className="block">{srv.name}</span>
                {srv.description && (
                  <span className="mt-0.5 block text-xs font-normal text-slate-500">
                    {srv.description}
                  </span>
                )}
                <span className="mt-1 block text-xs font-bold text-amber-600">
                  {currency(Number(srv.price || 0))}
                </span>
              </ChoiceButton>
            ))
          )}
        </Choice>
      )}

      {/* 3. Phòng khám */}
      {selectedService && rooms.length > 0 && (
        <Choice title="3. Chọn phòng khám" icon={<DoorOpen className="h-5 w-5" />}>
          {rooms.map(({ room, remainingSlots }) => (
            <ChoiceButton
              key={room.id}
              selected={selectedRoom?.id === room.id}
              onClick={() => selectRoom(room)}
            >
              <span className="block">
                {room.code} · {room.name}
              </span>
              <span className="mt-0.5 block text-xs font-normal text-slate-500">
                Còn {remainingSlots} lượt trống
              </span>
            </ChoiceButton>
          ))}
        </Choice>
      )}

      {/* 4. Ngày khám */}
      {selectedRoom && dates.length > 0 && (
        <Choice title="4. Chọn ngày khám" icon={<CalendarDays className="h-5 w-5" />}>
          {dates.map((date) => (
            <ChoiceButton
              key={date}
              selected={selectedDate === date}
              onClick={() => selectDate(date)}
            >
              <span className="capitalize">{dateLabel(date)}</span>
            </ChoiceButton>
          ))}
        </Choice>
      )}

      {/* 5. Giờ khám */}
      {selectedDate && timeSessions.length > 0 && (
        <Choice title="5. Chọn giờ khám" icon={<Clock3 className="h-5 w-5" />}>
          <div className="grid gap-2 sm:grid-cols-3">
            {timeSessions.map((session: any) => {
              const slot = session.slot;
              const remaining =
                typeof slot.capacity === 'number' && typeof slot.bookedCount === 'number'
                  ? slot.capacity - slot.bookedCount
                  : 1;
              const doctorName = slot.doctorWorkplace?.doctor?.fullName;
              const doctorTitle = slot.doctorWorkplace?.doctor?.title;
              return (
                <ChoiceButton
                  key={session.id}
                  selected={selectedSlotId === slot.id}
                  onClick={() => selectSlot(session)}
                >
                  <span className="block">{timeLabel(slot.startTime, slot.endTime)}</span>
                  <span className="mt-0.5 block text-xs font-normal text-slate-500">
                    Còn {remaining} chỗ
                  </span>
                  {doctorName && (
                    <span className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-800">
                      <UserRound className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {doctorTitle ? `${doctorTitle} ` : ''}
                        {doctorName}
                      </span>
                    </span>
                  )}
                </ChoiceButton>
              );
            })}
          </div>
        </Choice>
      )}

      <div className="flex justify-end">
        <Button
          disabled={!selectedSlotId}
          onClick={onNext}
          className="h-12 rounded-xl bg-emerald-700 px-8 font-bold hover:bg-emerald-800"
        >
          Tiếp tục
        </Button>
      </div>
    </div>
  );
}

function Choice({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5">
      <h3 className="flex items-center gap-2 font-bold text-slate-900">
        <span className="text-emerald-700">{icon}</span>
        {title}
      </h3>
      <div className="grid gap-2">{children}</div>
    </section>
  );
}

function ChoiceButton({
  selected = false,
  onClick,
  children,
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left text-sm font-semibold transition-colors ${
        selected
          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
          : 'border-slate-200 bg-white hover:border-emerald-300'
      }`}
    >
      <span className="min-w-0 flex-1">{children}</span>
      {selected && <Check className="h-4 w-4 shrink-0 text-emerald-700" />}
    </button>
  );
}
