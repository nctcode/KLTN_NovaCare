import { ConsultationStatus, PrismaClient, SlotStatus } from '@prisma/client';

const prisma = new PrismaClient();

const AFTER_HOURS_SERVICE_NAME = 'Khám dịch vụ ngoài giờ';
const AFTER_HOURS_PRICE = 270_000;
const AFTER_HOURS_DURATION = 60;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000; // UTC+7
const DAYS_AHEAD = 28; // 4 tuần tới (8 ngày Thứ 7 & Chủ nhật)
const ROOM_SESSION_CAPACITY = 5;
const TARGET_SESSIONS_PER_WEEKEND_DAY = 1;

// Các khung giờ 60 phút ứng viên (giờ Việt Nam)
const CANDIDATE_WINDOWS: Array<[number, number]> = [
  [8, 0],
  [9, 0],
  [10, 0],
  [11, 0],
  [13, 30],
  [14, 30],
  [15, 30],
  [16, 30],
];

type TimeInterval = { start: number; end: number };

function vnDateParts(date: Date) {
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  return {
    year: vn.getUTCFullYear(),
    month: vn.getUTCMonth(),
    day: vn.getUTCDate(),
    dow: vn.getUTCDay(), // 0 = Chủ nhật, 6 = Thứ 7
  };
}

function vnDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  return new Date(Date.UTC(year, month, day, hour, minute, 0, 0) - VN_OFFSET_MS);
}

function vnDayKey(date: Date): string {
  const p = vnDateParts(date);
  return `${p.year}-${String(p.month + 1).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

function hasOverlap(intervals: TimeInterval[], start: number, end: number): boolean {
  return intervals.some((iv) => iv.start < end && iv.end > start);
}

function pushInterval(map: Map<string, TimeInterval[]>, key: string, iv: TimeInterval) {
  const list = map.get(key) || [];
  list.push(iv);
  map.set(key, list);
}

async function main() {
  console.log('🌙 Bắt đầu tạo lịch khám ngoài giờ (Thứ 7 & Chủ nhật) cho toàn bộ bác sĩ...');

  const now = new Date();
  const baseVn = vnDateParts(now);

  // Xây dựng danh sách 28 ngày tới (bắt đầu từ ngày mai theo giờ VN)
  const upcomingWeekendDays: Array<{
    year: number;
    month: number;
    day: number;
    dow: number;
    dateOnly: Date;
    dayKey: string;
  }> = [];

  for (let offset = 1; offset <= DAYS_AHEAD; offset++) {
    const dt = new Date(Date.UTC(baseVn.year, baseVn.month, baseVn.day + offset, 0, 0, 0, 0));
    const dow = dt.getUTCDay();
    if (dow === 0 || dow === 6) {
      const year = dt.getUTCFullYear();
      const month = dt.getUTCMonth();
      const day = dt.getUTCDate();
      const dayKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      upcomingWeekendDays.push({ year, month, day, dow, dateOnly: dt, dayKey });
    }
  }

  const rangeStart = vnDateTimeToUtc(baseVn.year, baseVn.month, baseVn.day + 1, 0, 0);
  const lastDayDt = new Date(Date.UTC(baseVn.year, baseVn.month, baseVn.day + DAYS_AHEAD + 1, 0, 0, 0, 0));
  const rangeEnd = vnDateTimeToUtc(
    lastDayDt.getUTCFullYear(),
    lastDayDt.getUTCMonth(),
    lastDayDt.getUTCDate(),
    23,
    59,
  );

  // 1. Nạp trước toàn bộ lịch bận của bác sĩ & phòng khám trong cửa sổ 28 ngày
  const [existingSlots, existingConsultations, existingRoomSessions, hospitals] = await Promise.all([
    prisma.appointmentSlot.findMany({
      where: {
        startTime: { lt: rangeEnd },
        endTime: { gt: rangeStart },
      },
      select: {
        id: true,
        doctorWorkplaceId: true,
        startTime: true,
        endTime: true,
        isActive: true,
        doctorWorkplace: { select: { doctorId: true } },
        roomSession: { select: { id: true, mode: true, service: { select: { duration: true } } } },
      },
    }),
    prisma.consultationSession.findMany({
      where: {
        scheduledStartAt: { not: null, lt: rangeEnd },
        status: { notIn: [ConsultationStatus.CANCELLED, ConsultationStatus.EXPIRED] },
      },
      select: {
        doctorId: true,
        scheduledStartAt: true,
        scheduledEndAt: true,
      },
    }),
    prisma.clinicRoomSession.findMany({
      where: {
        slot: { startTime: { lt: rangeEnd }, endTime: { gt: rangeStart } },
      },
      select: {
        id: true,
        roomId: true,
        mode: true,
        slot: { select: { doctorWorkplaceId: true, startTime: true, endTime: true } },
        service: { select: { duration: true } },
      },
    }),
    prisma.hospital.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  const doctorBusyIntervals = new Map<string, TimeInterval[]>();
  const exactStartOccupied = new Set<string>(); // Tránh đụng @@unique([doctorWorkplaceId, startTime])

  for (const slot of existingSlots) {
    exactStartOccupied.add(`${slot.doctorWorkplaceId}_${slot.startTime.getTime()}`);
    if (!slot.isActive) continue;
    const durationMs = slot.roomSession?.service?.duration
      ? slot.roomSession.service.duration * 60_000
      : 0;
    const effectiveEnd = Math.max(slot.endTime.getTime(), slot.startTime.getTime() + durationMs);
    pushInterval(doctorBusyIntervals, slot.doctorWorkplace.doctorId, {
      start: slot.startTime.getTime(),
      end: effectiveEnd,
    });
  }

  for (const cs of existingConsultations) {
    if (!cs.scheduledStartAt) continue;
    const start = cs.scheduledStartAt.getTime();
    const end = cs.scheduledEndAt ? cs.scheduledEndAt.getTime() : start + 30 * 60_000;
    if (end > rangeStart.getTime() && start < rangeEnd.getTime()) {
      pushInterval(doctorBusyIntervals, cs.doctorId, { start, end });
    }
  }

  const roomBusyIntervals = new Map<string, TimeInterval[]>();
  const existingAfterHoursCountByWpDay = new Map<string, number>();

  for (const rs of existingRoomSessions) {
    const start = rs.slot.startTime.getTime();
    const end = Math.max(rs.slot.endTime.getTime(), start + rs.service.duration * 60_000);
    pushInterval(roomBusyIntervals, rs.roomId, { start, end });
    if (rs.mode === 'AFTER_HOURS') {
      const key = `${rs.slot.doctorWorkplaceId}_${vnDayKey(rs.slot.startTime)}`;
      existingAfterHoursCountByWpDay.set(key, (existingAfterHoursCountByWpDay.get(key) || 0) + 1);
    }
  }

  let totalWorkplacesProcessed = 0;
  let totalCreatedSessions = 0;
  let totalSkippedIdempotent = 0;
  let totalRoomsEnsured = 0;
  let totalUnassignedWpDays = 0;

  // 2. Duyệt từng bệnh viện -> từng chuyên khoa -> từng bác sĩ (workplace)
  for (const hospital of hospitals) {
    const hospitalSpecialties = await prisma.hospitalSpecialty.findMany({
      where: { hospitalId: hospital.id, isActive: true, specialty: { isActive: true } },
      include: { specialty: true },
      orderBy: { specialty: { name: 'asc' } },
    });

    let hospCreated = 0;

    for (let sIdx = 0; sIdx < hospitalSpecialties.length; sIdx++) {
      const { specialtyId, specialty } = hospitalSpecialties[sIdx];
      const specCode = String(sIdx + 1).padStart(2, '0');

      const workplaces = await prisma.doctorWorkplace.findMany({
        where: {
          hospitalId: hospital.id,
          specialtyId,
          isActive: true,
          doctor: { isActive: true },
        },
        include: { doctor: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: 'asc' },
      });

      if (!workplaces.length) continue;

      // Bật AfterHoursSpecialtyConfig cho chuyên khoa này
      await prisma.afterHoursSpecialtyConfig.upsert({
        where: { hospitalId_specialtyId: { hospitalId: hospital.id, specialtyId } },
        create: { hospitalId: hospital.id, specialtyId, isActive: true },
        update: { isActive: true },
      });

      // Đảm bảo dịch vụ Khám dịch vụ ngoài giờ (270.000đ, 60 phút)
      const existingSvc = await prisma.medicalService.findFirst({
        where: { hospitalId: hospital.id, specialtyId, name: AFTER_HOURS_SERVICE_NAME },
      });
      const afterHoursService = existingSvc
        ? await prisma.medicalService.update({
            where: { id: existingSvc.id },
            data: {
              price: AFTER_HOURS_PRICE,
              duration: AFTER_HOURS_DURATION,
              description: 'Dịch vụ khám ngoài giờ áp dụng thứ bảy và chủ nhật.',
              isActive: true,
            },
          })
        : await prisma.medicalService.create({
            data: {
              hospitalId: hospital.id,
              specialtyId,
              name: AFTER_HOURS_SERVICE_NAME,
              description: 'Dịch vụ khám ngoài giờ áp dụng thứ bảy và chủ nhật.',
              price: AFTER_HOURS_PRICE,
              duration: AFTER_HOURS_DURATION,
              isActive: true,
            },
          });

      // Nạp các phòng ngoài giờ hiện có hoặc khởi tạo ít nhất NG-XX-01
      const roomPrefix = `NG-${specCode}-`;
      const defaultRoomCode = `${roomPrefix}01`;
      await prisma.clinicRoom.upsert({
        where: { hospitalId_code: { hospitalId: hospital.id, code: defaultRoomCode } },
        create: {
          hospitalId: hospital.id,
          specialtyId,
          code: defaultRoomCode,
          name: `Phòng khám Ngoài giờ ${specialty.name} 01`,
          isActive: true,
        },
        update: {
          specialtyId,
          name: `Phòng khám Ngoài giờ ${specialty.name} 01`,
          isActive: true,
        },
      });

      const specRooms = await prisma.clinicRoom.findMany({
        where: {
          hospitalId: hospital.id,
          specialtyId,
          isActive: true,
          code: { startsWith: roomPrefix },
        },
        orderBy: { code: 'asc' },
      });
      totalRoomsEnsured += specRooms.length;

      // Helper tìm/tạo phòng ngoài giờ tiếp theo nếu các phòng hiện có đều kín khung giờ
      const getOrCreateNextRoom = async () => {
        const existingCodes = new Set(specRooms.map((r) => r.code));
        let idx = specRooms.length + 1;
        while (idx <= 99) {
          const code = `${roomPrefix}${String(idx).padStart(2, '0')}`;
          if (!existingCodes.has(code)) {
            const createdRoom = await prisma.clinicRoom.upsert({
              where: { hospitalId_code: { hospitalId: hospital.id, code } },
              create: {
                hospitalId: hospital.id,
                specialtyId,
                code,
                name: `Phòng khám Ngoài giờ ${specialty.name} ${String(idx).padStart(2, '0')}`,
                isActive: true,
              },
              update: {
                specialtyId,
                name: `Phòng khám Ngoài giờ ${specialty.name} ${String(idx).padStart(2, '0')}`,
                isActive: true,
              },
            });
            specRooms.push(createdRoom);
            totalRoomsEnsured++;
            return createdRoom;
          }
          idx++;
        }
        return null;
      };

      for (let wpIdx = 0; wpIdx < workplaces.length; wpIdx++) {
        const wp = workplaces[wpIdx];
        totalWorkplacesProcessed++;

        for (let dayIdx = 0; dayIdx < upcomingWeekendDays.length; dayIdx++) {
          const d = upcomingWeekendDays[dayIdx];
          const wpDayKey = `${wp.id}_${d.dayKey}`;
          const existingCount = existingAfterHoursCountByWpDay.get(wpDayKey) || 0;
          if (existingCount >= TARGET_SESSIONS_PER_WEEKEND_DAY) {
            totalSkippedIdempotent++;
            continue;
          }

          const startOffset = (wpIdx + dayIdx) % CANDIDATE_WINDOWS.length;
          const docBusy = doctorBusyIntervals.get(wp.doctorId) || [];

          let chosenWin: { startDate: Date; endDate: Date; startMs: number; endMs: number } | null =
            null;
          let chosenRoom: (typeof specRooms)[number] | null = null;

          // Tìm khung giờ bác sĩ rảnh và phòng hiện có còn trống
          for (let attempt = 0; attempt < CANDIDATE_WINDOWS.length; attempt++) {
            const [hh, mm] = CANDIDATE_WINDOWS[(startOffset + attempt) % CANDIDATE_WINDOWS.length];
            const startDate = vnDateTimeToUtc(d.year, d.month, d.day, hh, mm);
            const endDate = new Date(startDate.getTime() + AFTER_HOURS_DURATION * 60_000);
            const startMs = startDate.getTime();
            const endMs = endDate.getTime();

            if (exactStartOccupied.has(`${wp.id}_${startMs}`)) continue;
            if (hasOverlap(docBusy, startMs, endMs)) continue;

            const freeRoom = specRooms.find(
              (r) => !hasOverlap(roomBusyIntervals.get(r.id) || [], startMs, endMs),
            );
            if (freeRoom) {
              chosenWin = { startDate, endDate, startMs, endMs };
              chosenRoom = freeRoom;
              break;
            }
          }

          // Nếu bác sĩ rảnh nhưng tất cả phòng hiện có đều kín, mở thêm phòng ngoài giờ mới
          if (!chosenWin) {
            for (let attempt = 0; attempt < CANDIDATE_WINDOWS.length; attempt++) {
              const [hh, mm] =
                CANDIDATE_WINDOWS[(startOffset + attempt) % CANDIDATE_WINDOWS.length];
              const startDate = vnDateTimeToUtc(d.year, d.month, d.day, hh, mm);
              const endDate = new Date(startDate.getTime() + AFTER_HOURS_DURATION * 60_000);
              const startMs = startDate.getTime();
              const endMs = endDate.getTime();

              if (exactStartOccupied.has(`${wp.id}_${startMs}`)) continue;
              if (hasOverlap(docBusy, startMs, endMs)) continue;

              const newRoom = await getOrCreateNextRoom();
              if (newRoom) {
                chosenWin = { startDate, endDate, startMs, endMs };
                chosenRoom = newRoom;
                break;
              }
            }
          }

          if (!chosenWin || !chosenRoom) {
            totalUnassignedWpDays++;
            continue;
          }

          // Tạo 1 slot duy nhất dài 60 phút và gắn ngay ClinicRoomSession trong transaction
          await prisma.$transaction(async (tx) => {
            const slot = await tx.appointmentSlot.create({
              data: {
                doctorWorkplaceId: wp.id,
                date: d.dateOnly,
                startTime: chosenWin.startDate,
                endTime: chosenWin.endDate,
                capacity: ROOM_SESSION_CAPACITY,
                bookedCount: 0,
                isAvailable: true,
                isActive: true,
                status: SlotStatus.AVAILABLE,
              },
            });

            await tx.clinicRoomSession.create({
              data: {
                roomId: chosenRoom.id,
                medicalServiceId: afterHoursService.id,
                slotId: slot.id,
                mode: 'AFTER_HOURS',
              },
            });
          });

          exactStartOccupied.add(`${wp.id}_${chosenWin.startMs}`);
          pushInterval(doctorBusyIntervals, wp.doctorId, {
            start: chosenWin.startMs,
            end: chosenWin.endMs,
          });
          pushInterval(roomBusyIntervals, chosenRoom.id, {
            start: chosenWin.startMs,
            end: chosenWin.endMs,
          });
          existingAfterHoursCountByWpDay.set(wpDayKey, existingCount + 1);

          hospCreated++;
          totalCreatedSessions++;
        }
      }
    }

    console.log(`✅ ${hospital.name}: +${hospCreated} ca khám ngoài giờ mới`);
  }

  // 3. Kiểm tra hậu kiểm toàn hệ thống (Post-Run Audit)
  const auditNow = new Date();
  const [activeWorkplaces, allUpcomingSlots, allUpcomingSessions, upcomingConsultations] =
    await Promise.all([
      prisma.doctorWorkplace.findMany({
        where: { isActive: true, doctor: { isActive: true }, hospital: { isActive: true } },
        select: { doctorId: true },
      }),
      prisma.appointmentSlot.findMany({
        where: { isActive: true, endTime: { gt: auditNow } },
        select: {
          id: true,
          startTime: true,
          endTime: true,
          doctorWorkplace: { select: { doctorId: true } },
          roomSession: { select: { id: true, mode: true } },
        },
        orderBy: { startTime: 'asc' },
      }),
      prisma.clinicRoomSession.findMany({
        where: { slot: { isActive: true, endTime: { gt: auditNow } } },
        select: {
          id: true,
          roomId: true,
          mode: true,
          slot: {
            select: {
              id: true,
              startTime: true,
              endTime: true,
              doctorWorkplace: { select: { doctorId: true } },
            },
          },
          service: { select: { duration: true } },
        },
        orderBy: { slot: { startTime: 'asc' } },
      }),
      prisma.consultationSession.findMany({
        where: {
          scheduledStartAt: { not: null, gt: auditNow },
          status: { notIn: [ConsultationStatus.CANCELLED, ConsultationStatus.EXPIRED] },
        },
        select: { doctorId: true, scheduledStartAt: true, scheduledEndAt: true },
      }),
    ]);

  const totalActiveDoctors = new Set(activeWorkplaces.map((w) => w.doctorId)).size;
  const doctorsWithAfterHours = new Set(
    allUpcomingSessions
      .filter((s) => s.mode === 'AFTER_HOURS')
      .map((s) => s.slot.doctorWorkplace.doctorId),
  ).size;

  // Nhóm slot theo bác sĩ để kiểm tra trùng giờ giữa AFTER_HOURS với mọi slot khác
  const slotsByDoctor = new Map<string, typeof allUpcomingSlots>();
  for (const s of allUpcomingSlots) {
    const list = slotsByDoctor.get(s.doctorWorkplace.doctorId) || [];
    list.push(s);
    slotsByDoctor.set(s.doctorWorkplace.doctorId, list);
  }

  let doctorOverlapCount = 0;
  for (const [, list] of slotsByDoctor) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.roomSession?.mode !== 'AFTER_HOURS') continue;
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const b = list[j];
        if (
          a.startTime.getTime() < b.endTime.getTime() &&
          a.endTime.getTime() > b.startTime.getTime()
        ) {
          doctorOverlapCount++;
        }
      }
    }
  }

  // Kiểm tra trùng với lịch tư vấn Video/Online
  for (const s of allUpcomingSessions) {
    if (s.mode !== 'AFTER_HOURS') continue;
    const docId = s.slot.doctorWorkplace.doctorId;
    const aStart = s.slot.startTime.getTime();
    const aEnd = Math.max(s.slot.endTime.getTime(), aStart + s.service.duration * 60_000);
    for (const cs of upcomingConsultations) {
      if (cs.doctorId !== docId || !cs.scheduledStartAt) continue;
      const cStart = cs.scheduledStartAt.getTime();
      const cEnd = cs.scheduledEndAt ? cs.scheduledEndAt.getTime() : cStart + 30 * 60_000;
      if (aStart < cEnd && aEnd > cStart) {
        doctorOverlapCount++;
      }
    }
  }

  // Kiểm tra trùng giờ theo phòng khám
  const sessionsByRoom = new Map<string, Array<{ id: string; start: number; end: number }>>();
  for (const rs of allUpcomingSessions) {
    const start = rs.slot.startTime.getTime();
    const end = Math.max(rs.slot.endTime.getTime(), start + rs.service.duration * 60_000);
    const list = sessionsByRoom.get(rs.roomId) || [];
    list.push({ id: rs.id, start, end });
    sessionsByRoom.set(rs.roomId, list);
  }

  let roomOverlapCount = 0;
  for (const [, list] of sessionsByRoom) {
    list.sort((x, y) => x.start - y.start);
    for (let i = 1; i < list.length; i++) {
      if (list[i].start < list[i - 1].end) {
        roomOverlapCount++;
      }
    }
  }

  // Kiểm tra vi phạm ngày thường (Thứ 2 - Thứ 6)
  let weekdayViolationCount = 0;
  for (const rs of allUpcomingSessions) {
    if (rs.mode !== 'AFTER_HOURS') continue;
    const dow = vnDateParts(rs.slot.startTime).dow;
    if (dow !== 0 && dow !== 6) {
      weekdayViolationCount++;
    }
  }

  console.log('\n📊 BÁO CÁO TỔNG HỢP LỊCH KHÁM NGOÀI GIỜ:');
  console.log(`   - Tổng bác sĩ hoạt động (có nơi làm việc): ${totalActiveDoctors}`);
  console.log(`   - Bác sĩ đã có lịch khám ngoài giờ sắp tới: ${doctorsWithAfterHours}/${totalActiveDoctors}`);
  console.log(`   - Tổng đơn vị công tác (workplace) đã duyệt: ${totalWorkplacesProcessed}`);
  console.log(`   - Phòng khám ngoài giờ đã đảm bảo: ${totalRoomsEnsured}`);
  console.log(`   - Ca khám ngoài giờ tạo mới: +${totalCreatedSessions}`);
  console.log(`   - Ca bỏ qua (đã đủ định mức ngày cuối tuần): ${totalSkippedIdempotent}`);
  console.log(`   - Ca không thể xếp do bác sĩ bận kín ngày: ${totalUnassignedWpDays}`);
  console.log('\n🔍 KẾT QUẢ HẬU KIỂM XUNG ĐỘT:');
  console.log(`   - Xung đột lịch bác sĩ (với Bác sĩ / Dịch vụ / Video / Ngoài giờ khác): ${doctorOverlapCount}`);
  console.log(`   - Xung đột phòng khám: ${roomOverlapCount}`);
  console.log(`   - Vi phạm ngày thường (ngoài Thứ 7 & Chủ nhật): ${weekdayViolationCount}`);

  if (doctorOverlapCount > 0 || roomOverlapCount > 0 || weekdayViolationCount > 0) {
    console.error('❌ Phát hiện xung đột lịch sau khi khởi tạo!');
    process.exit(1);
  }

  console.log('🎉 Hoàn tất không có xung đột!');
}

main()
  .catch((e) => {
    console.error('❌ Lỗi tạo lịch khám ngoài giờ:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
