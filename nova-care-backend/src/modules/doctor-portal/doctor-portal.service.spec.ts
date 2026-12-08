import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DoctorPortalService } from './doctor-portal.service';

describe('DoctorPortalService', () => {
  const doctor = {
    id: 'doctor-a',
    userId: 'user-a',
    fullName: 'Doctor A',
    workPlaces: [{ id: 'workplace-a' }],
    user: { id: 'user-a', role: 'DOCTOR' },
  };

  function createPrisma() {
    return {
      doctor: { findFirst: jest.fn().mockResolvedValue(doctor), update: jest.fn() },
      appointment: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn(),
      },
      doctorSchedule: { findMany: jest.fn().mockResolvedValue([]) },
      appointmentSlot: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      notification: { count: jest.fn().mockResolvedValue(0) },
      auditLog: { create: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
      user: { update: jest.fn() },
      $transaction: jest.fn(),
    };
  }

  it('scopes appointment listing to the Doctor profile derived from current user', async () => {
    const prisma = createPrisma();
    const service = new DoctorPortalService(prisma as any);

    await service.getAppointments('user-a', {
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    });

    expect(prisma.doctor.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: 'user-a' }),
    }));
    expect(prisma.appointment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        slot: expect.objectContaining({ doctorWorkplace: { doctorId: 'doctor-a' } }),
      }),
    }));
  });

  it('rejects a Doctor account without an active linked profile', async () => {
    const prisma = createPrisma();
    prisma.doctor.findFirst.mockResolvedValueOnce(null as any);
    const service = new DoctorPortalService(prisma as any);

    await expect(service.getProfile('unlinked-user')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not return an appointment assigned to another Doctor', async () => {
    const prisma = createPrisma();
    prisma.appointment.findFirst.mockResolvedValueOnce(null as any);
    const service = new DoctorPortalService(prisma as any);

    await expect(service.getAppointment('user-a', 'appointment-of-doctor-b'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.appointment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: 'appointment-of-doctor-b',
        slot: { doctorWorkplace: { doctorId: 'doctor-a' } },
      },
    }));
  });

  it('publishes clinical result, creates prescription & notification, and marks appointment COMPLETED', async () => {
    const prisma = createPrisma();
    prisma.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-1',
      bookingCode: 'NOVA-20261208-0001',
      status: 'PAID',
      reason: 'Đau đầu kéo dài',
      symptoms: null,
      patientProfileId: 'profile-1',
      patientProfile: { id: 'profile-1', userId: 'patient-user-1', fullName: 'Nguyễn Văn A' },
      medicalEncounter: null,
      slot: {
        doctorWorkplace: {
          hospitalId: 'hosp-1',
          hospital: { id: 'hosp-1', name: 'BV NovaCare' },
          specialty: { id: 'spec-1', name: 'Nội tổng quát' },
        },
      },
    });

    const createdEncounter = {
      id: 'enc-1',
      encounterCode: 'ENC-20261208-ABC123',
      status: 'PUBLISHED',
      diagnoses: [{ icdCode: 'R51', diseaseName: 'Đau đầu', isPrimary: true }],
      observations: [{ name: 'Nhịp tim', value: '76', unit: 'lần/phút' }],
      prescription: { prescriptionCode: 'RX-20261208-XYZ123', items: [{ drugName: 'Paracetamol 500mg' }] },
    };

    const tx = {
      medicalEncounter: {
        create: jest.fn().mockResolvedValue({ id: 'enc-1', encounterCode: 'ENC-20261208-ABC123' }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(createdEncounter),
      },
      diagnosis: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      observation: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      prescription: { create: jest.fn().mockResolvedValue({ id: 'rx-1' }) },
      appointment: { update: jest.fn().mockResolvedValue({ id: 'appt-1', status: 'COMPLETED' }) },
      appointmentStatusHistory: { create: jest.fn().mockResolvedValue({ id: 'hist-1' }) },
      notification: { create: jest.fn().mockResolvedValue({ id: 'notif-1' }) },
    };
    prisma.$transaction.mockImplementationOnce((cb: any) => cb(tx));

    const service = new DoctorPortalService(prisma as any);
    const res = await service.submitClinicalResult('user-a', 'appt-1', {
      clinicalSummary: 'Bệnh nhân tỉnh, đau đầu vùng trán 2 ngày',
      conclusion: 'Đau đầu căng cơ, điều trị ngoại trú',
      diagnoses: [{ icdCode: 'R51', diseaseName: 'Đau đầu', isPrimary: true }],
      observations: [{ name: 'Nhịp tim', value: '76', unit: 'lần/phút' }],
      prescriptionItems: [
        { drugName: 'Paracetamol 500mg', dosage: '1 viên/lần', usageInstruction: 'Uống khi đau', quantity: 10 },
      ],
    });

    expect(tx.medicalEncounter.create).toHaveBeenCalledTimes(1);
    expect(tx.diagnosis.createMany).toHaveBeenCalledTimes(1);
    expect(tx.observation.createMany).toHaveBeenCalledTimes(1);
    expect(tx.prescription.create).toHaveBeenCalledTimes(1);
    expect(tx.appointment.update).toHaveBeenCalledWith({
      where: { id: 'appt-1' },
      data: { status: 'COMPLETED' },
    });
    expect(tx.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'PUBLISH_CLINICAL_RESULT' }),
    }));
    expect(res.appointmentStatus).toBe('COMPLETED');
    expect(res.status).toBe('PUBLISHED');
  });

  it('rejects clinical result submission for a CANCELLED appointment', async () => {
    const prisma = createPrisma();
    prisma.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-cancelled',
      status: 'CANCELLED',
      medicalEncounter: null,
      slot: { doctorWorkplace: { hospitalId: 'hosp-1', specialty: { name: 'Nội' } } },
    });
    const service = new DoctorPortalService(prisma as any);

    await expect(
      service.submitClinicalResult('user-a', 'appt-cancelled', {
        clinicalSummary: 'Tóm tắt lâm sàng',
        conclusion: 'Kết luận',
        diagnoses: [{ icdCode: 'J00', diseaseName: 'Viêm mũi họng cấp' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects clinical result submission when encounter is already PUBLISHED', async () => {
    const prisma = createPrisma();
    prisma.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-done',
      status: 'COMPLETED',
      medicalEncounter: { id: 'enc-old', status: 'PUBLISHED' },
      slot: { doctorWorkplace: { hospitalId: 'hosp-1', specialty: { name: 'Nội' } } },
    });
    const service = new DoctorPortalService(prisma as any);

    await expect(
      service.submitClinicalResult('user-a', 'appt-done', {
        clinicalSummary: 'Tóm tắt lâm sàng',
        conclusion: 'Kết luận',
        diagnoses: [{ icdCode: 'J00', diseaseName: 'Viêm mũi họng cấp' }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('still resolves cleanly when auditLog.create fails (e.g. missing DB column)', async () => {
    const prisma = createPrisma();
    prisma.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-2',
      bookingCode: 'NOVA-20261208-0002',
      status: 'CONFIRMED',
      reason: 'Đau khớp gối',
      symptoms: null,
      patientProfileId: 'profile-1',
      patientProfile: { id: 'profile-1', userId: 'patient-user-1', fullName: 'Nguyễn Văn A' },
      medicalEncounter: null,
      slot: {
        doctorWorkplace: {
          hospitalId: 'hosp-1',
          hospital: { id: 'hosp-1', name: 'BV NovaCare' },
          specialty: { id: 'spec-1', name: 'Cơ xương khớp' },
        },
      },
    });
    prisma.auditLog.create.mockRejectedValueOnce(new Error('The column `success` does not exist in the current database.'));

    const createdEncounter = {
      id: 'enc-2',
      encounterCode: 'ENC-20261208-DEF456',
      status: 'PUBLISHED',
      diagnoses: [{ icdCode: 'M19.9', diseaseName: 'Thoái hóa khớp', isPrimary: true }],
      observations: [],
      prescription: null,
    };

    const tx = {
      medicalEncounter: {
        create: jest.fn().mockResolvedValue({ id: 'enc-2', encounterCode: 'ENC-20261208-DEF456' }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(createdEncounter),
      },
      diagnosis: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      observation: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
      prescription: { create: jest.fn() },
      appointment: { update: jest.fn().mockResolvedValue({ id: 'appt-2', status: 'COMPLETED' }) },
      appointmentStatusHistory: { create: jest.fn().mockResolvedValue({ id: 'hist-2' }) },
      notification: { create: jest.fn().mockResolvedValue({ id: 'notif-2' }) },
    };
    prisma.$transaction.mockImplementationOnce((cb: any) => cb(tx));

    const service = new DoctorPortalService(prisma as any);
    const res = await service.submitClinicalResult('user-a', 'appt-2', {
      clinicalSummary: 'Tóm tắt lâm sàng',
      conclusion: 'Kết luận',
      diagnoses: [{ icdCode: 'M19.9', diseaseName: 'Thoái hóa khớp' }],
    });

    expect(res.status).toBe('PUBLISHED');
    expect(res.appointmentStatus).toBe('COMPLETED');
  });
});
