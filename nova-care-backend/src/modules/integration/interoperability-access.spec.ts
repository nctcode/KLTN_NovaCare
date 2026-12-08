import { ForbiddenException } from '@nestjs/common';
import { ConsentService } from './consent.service';
import { InteroperabilityPortalService } from './interoperability-portal.service';

describe('Interoperability Access Logs & Share Code Lookup', () => {
  describe('ConsentService.getSharedAccessLogs', () => {
    it('merges auditLogs and matching MedicalPassportAccessLog entries into Mobile/Web shape', async () => {
      const prisma: any = {
        patientProfile: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'prof-1',
            userId: 'user-1',
            patientCode: 'NOVA-086204008854',
            identityNumber: '086204008854',
            isDefault: true,
          }),
        },
        auditLog: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'audit-1',
              createdAt: new Date('2026-12-08T09:00:00Z'),
              newValue: {
                consentId: 'cons-12345678',
                sourceHospitalId: 'hosp-a',
                targetHospitalId: 'hosp-b',
                encounterIds: ['enc-1'],
              },
              user: { fullName: 'BS. A', hospital: { id: 'hosp-b', name: 'BV B' } },
            },
          ]),
        },
        medicalPassportAccessLog: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'mpl-1',
              accessedAt: new Date('2026-12-08T11:30:00Z'),
              userAgent: JSON.stringify({
                hospitalId: 'hosp-c',
                hospitalName: 'Bệnh viện Sản Nhi NovaCare',
                doctorName: 'BS.CKI Bùi Anh Nguyên',
                purpose: 'Hội chẩn liên viện',
                method: 'MPI',
                patientCode: 'NOVA-086204008854',
                identityNumber: '086204008854',
                scopeEncounterIdsCount: 2,
                encounterIds: ['enc-1', 'enc-2'],
              }),
              share: { id: 'sh-audit', shareToken: 'NC-AUDIT-0862', sharedWith: 'BS · BV' },
            },
            {
              id: 'mpl-other-profile',
              accessedAt: new Date('2026-12-08T11:35:00Z'),
              userAgent: JSON.stringify({
                patientProfileId: 'prof-2',
                hospitalName: 'BV Khác',
              }),
              share: { id: 'sh-audit', shareToken: 'NC-AUDIT-0862', sharedWith: 'BV Khác' },
            },
          ]),
        },
      };

      const service = new ConsentService(prisma);
      const logs = await service.getSharedAccessLogs('user-1', 'prof-1');

      expect(logs).toHaveLength(2);
      expect(logs[0]).toMatchObject({
        id: 'mpl-1',
        user: {
          fullName: 'BS.CKI Bùi Anh Nguyên',
          hospital: { id: 'hosp-c', name: 'Bệnh viện Sản Nhi NovaCare' },
        },
        newValue: {
          targetHospitalId: 'hosp-c',
          encounterCount: 2,
          method: 'MPI',
          source: 'HIS_PORTAL',
        },
      });
      expect(logs[1].id).toBe('audit-1');
    });
  });

  describe('InteroperabilityPortalService Share Code lookup', () => {
    function buildPortalPrisma(overrides: Partial<any> = {}) {
      const shareRecord = {
        id: 'share-1',
        passportId: 'pass-1',
        shareToken: 'NC-1I5Z-QOI5',
        pinCode: '1122',
        isActive: true,
        revokedAt: null,
        validUntil: new Date(Date.now() + 60 * 60 * 1000),
        sharedWith: 'Bất kỳ bệnh viện nào có mã',
        allowedSections: ['Thông tin lần khám', 'Chẩn đoán', 'Cận lâm sàng', 'Điều trị'],
        medicalPassport: {
          id: 'pass-1',
          userId: 'user-1',
          user: {
            id: 'user-1',
            patientProfiles: [
              {
                id: 'prof-1',
                userId: 'user-1',
                fullName: 'Nguyễn Chí Thuận',
                patientCode: 'NOVA-086204008854',
                identityNumber: '086204008854',
                securityPin: '999999', // different from shareRecord.pinCode!
                isDefault: true,
              },
            ],
          },
        },
      };

      const prisma: any = {
        hospital: { findUnique: jest.fn().mockResolvedValue({ name: 'Bệnh viện Đa khoa NovaCare Sài Gòn' }) },
        doctor: { findUnique: jest.fn().mockResolvedValue({ fullName: 'Bùi Anh Nguyên', title: 'BS.CKI' }) },
        patientProfile: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue({ id: 'prof-1', userId: 'user-1' }),
        },
        medicalPassportShare: {
          findFirst: jest.fn().mockResolvedValue(shareRecord),
          update: jest.fn().mockResolvedValue(shareRecord),
        },
        patientConsent: { findMany: jest.fn().mockResolvedValue([]) },
        medicalEncounter: {
          count: jest.fn().mockResolvedValue(0),
          findMany: jest
            .fn()
            .mockResolvedValueOnce([
              { id: 'enc-1', hospital: { id: 'hosp-src', name: 'Bệnh viện Nguồn' } },
            ])
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce([
              {
                id: 'enc-1',
                encounterCode: 'ENC-001',
                encounterDate: new Date('2026-12-08T10:00:00Z'),
                hospitalId: 'hosp-src',
                hospital: { id: 'hosp-src', name: 'Bệnh viện Nguồn', address: 'Q1' },
                diagnoses: [{ icdCode: 'Z30.9', diseaseName: 'Khám định kỳ', isPrimary: true }],
                observations: [],
                prescription: null,
              },
            ]),
        },
        medicalPassport: {
          findUnique: jest.fn().mockResolvedValue({ id: 'pass-1', shares: [] }),
        },
        medicalPassportAccessLog: {
          create: jest.fn().mockResolvedValue({ id: 'log-1', accessedAt: new Date() }),
        },
        appointment: { findMany: jest.fn().mockResolvedValue([]) },
        ...overrides,
      };
      return prisma;
    }

    it('accepts NC-... Share Code with its 4-digit pinCode and increments share accessCount', async () => {
      const prisma = buildPortalPrisma();
      const service = new InteroperabilityPortalService(prisma);

      const res = await service.lookupPatientRecord({
        query: 'NC-1I5Z-QOI5',
        pin: '1122',
        hospitalId: 'hosp-dest',
        doctorId: 'doc-1',
      });

      expect(res.lookupType).toBe('SHARE_CODE');
      expect(res.consentScope.hasConsent).toBe(true);
      expect(res.hospitalGroups).toHaveLength(1);
      expect(prisma.medicalPassportShare.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'share-1' },
          data: expect.objectContaining({ accessCount: { increment: 1 } }),
        }),
      );
      expect(prisma.medicalPassportAccessLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ shareId: 'share-1' }),
        }),
      );
    });

    it('rejects Share Code lookup when the Share Code PIN is wrong', async () => {
      const prisma = buildPortalPrisma();
      const service = new InteroperabilityPortalService(prisma);

      await expect(
        service.lookupPatientRecord({
          query: 'NC-1I5Z-QOI5',
          pin: '0000',
          hospitalId: 'hosp-dest',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
