export type DoctorAppointmentStatus =
  | 'PENDING' | 'AWAITING_PAYMENT' | 'CONFIRMED' | 'PAID'
  | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'NO_SHOW' | 'FAILED' | 'REFUNDED';

export interface DoctorWorkplaceView {
  id: string;
  isPrimary: boolean;
  position?: string | null;
  hospital: { id: string; name: string; address?: string | null };
  branch?: { id: string; name: string; address?: string | null } | null;
  specialty: { id: string; name: string };
}

export interface DoctorProfileView {
  id: string;
  fullName: string;
  title?: string | null;
  qualification: string;
  yearsOfExperience: number;
  avatarUrl?: string | null;
  bio?: string | null;
  user: { id: string; email?: string | null; phone?: string | null; role: string };
  workPlaces: DoctorWorkplaceView[];
}

export interface DoctorScheduleView {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  breakStart?: string | null;
  breakEnd?: string | null;
  bookingType: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  doctorWorkplace: DoctorWorkplaceView;
}

export interface DoctorSlotView {
  id: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  status: string;
  doctorWorkplace: DoctorWorkplaceView;
  roomSession?: {
    mode: string;
    room: { id: string; code: string; name: string };
    service?: { id: string; name: string };
  } | null;
  _count?: { primaryAppointments: number };
}

export type ObservationCategory = 'VITAL_SIGNS' | 'LAB_RESULT' | 'IMAGING';

export interface DoctorDiagnosisView {
  id: string;
  icdCode: string;
  diseaseName: string;
  isPrimary: boolean;
  note?: string | null;
}

export interface DoctorObservationView {
  id: string;
  category: ObservationCategory;
  name: string;
  value: string;
  unit?: string | null;
  referenceRange?: string | null;
  interpretation?: string | null;
}

export interface DoctorPrescriptionItemView {
  id: string;
  drugName: string;
  dosage: string;
  usageInstruction: string;
  quantity: number;
  unit?: string | null;
  duration?: string | null;
  note?: string | null;
}

export interface DoctorMedicalEncounterView {
  id: string;
  encounterCode: string;
  encounterDate: string;
  doctorName: string;
  doctorTitle?: string | null;
  specialtyName: string;
  chiefComplaint?: string | null;
  clinicalSummary?: string | null;
  physicalExamination?: string | null;
  initialDiagnosis?: string | null;
  treatmentPlan?: string | null;
  doctorNotes?: string | null;
  conclusion?: string | null;
  revisitDate?: string | null;
  status: string;
  diagnoses: DoctorDiagnosisView[];
  observations: DoctorObservationView[];
  prescription?: {
    id: string;
    prescriptionCode: string;
    note?: string | null;
    items: DoctorPrescriptionItemView[];
  } | null;
}

export interface SubmitClinicalResultPayload {
  chiefComplaint?: string;
  clinicalSummary: string;
  physicalExamination?: string;
  initialDiagnosis?: string;
  treatmentPlan?: string;
  conclusion: string;
  doctorNotes?: string;
  revisitDate?: string;
  diagnoses: Array<{
    icdCode: string;
    diseaseName: string;
    isPrimary?: boolean;
    note?: string;
  }>;
  observations?: Array<{
    category?: ObservationCategory;
    name: string;
    value: string;
    unit?: string;
    referenceRange?: string;
    interpretation?: string;
  }>;
  prescriptionNote?: string;
  prescriptionItems?: Array<{
    drugName: string;
    dosage: string;
    usageInstruction: string;
    quantity: number;
    unit?: string;
    duration?: string;
    note?: string;
  }>;
}

export interface DoctorAppointmentView {
  id: string;
  bookingCode: string;
  status: DoctorAppointmentStatus;
  reason?: string | null;
  symptoms?: string | null;
  checkInAt?: string | null;
  patientProfile: {
    id: string;
    fullName: string;
    phone?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
    identityNumber?: string | null;
    address?: string | null;
  };
  medicalService?: { id: string; name: string; duration?: number } | null;
  preExamSession?: {
    id: string;
    status: string;
    riskLevel?: string | null;
    recommendations?: Record<string, unknown> | null;
    completedAt?: string | null;
  } | null;
  medicalEncounter?: DoctorMedicalEncounterView | null;
  slot: DoctorSlotView;
  statusHistory?: Array<{ id: string; status: string; note?: string | null; createdAt: string }>;
}

export interface DoctorDashboardView {
  date: string;
  doctor: DoctorProfileView;
  stats: {
    totalToday: number;
    upcomingToday: number;
    completedToday: number;
    slotsToday: number;
    unreadNotifications: number;
  };
  nextAppointments: DoctorAppointmentView[];
}

export interface DoctorSharedRecordView {
  id: string;
  encounterDate: string;
  hospitalName: string;
  specialtyName: string;
  doctorName: string;
  chiefComplaint?: string | null;
  clinicalSummary?: string | null;
  treatmentPlan?: string | null;
  conclusion?: string | null;
  initialDiagnosis?: string | null;
  diagnoses: Array<{ diseaseName: string; icdCode: string }>;
  observations: Array<{ name: string; value: string; unit?: string | null }>;
  prescription?: {
    note?: string | null;
    items: Array<{
      drugName: string;
      dosage: string;
      usageInstruction: string;
      duration?: string | null;
    }>;
  } | null;
}
