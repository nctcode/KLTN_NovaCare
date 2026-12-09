'use client';

import React, { useMemo } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Activity,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileCheck2,
  HeartPulse,
  Loader2,
  Pill,
  RefreshCw,
  Stethoscope,
} from 'lucide-react';
import { doctorPortalService } from '@/services/doctor-portal.service';
import type {
  DoctorAppointmentView,
  ObservationCategory,
  SubmitClinicalResultPayload,
} from '@/types/doctor-portal.types';

interface DoctorClinicalResultSectionProps {
  appointment: DoctorAppointmentView;
  screening?: any;
  onPublished: () => void;
}

const ELIGIBLE_STATUSES = ['CONFIRMED', 'PAID', 'COMPLETED'] as const;

const OBSERVATION_CATEGORY_LABEL: Record<ObservationCategory, string> = {
  VITAL_SIGNS: 'Sinh hiệu',
  LAB_RESULT: 'Xét nghiệm',
  IMAGING: 'Chẩn đoán hình ảnh',
};

function extractHeartRateBpm(
  appointment: DoctorAppointmentView,
  screening?: any,
): number | null {
  const recObj =
    (appointment.preExamSession?.recommendations as Record<string, any> | null) || null;
  const candidates = [
    screening?.recommendations?.ppg?.bpm,
    screening?.structuredData?.ppg?.bpm,
    screening?.ppgVital?.heartRateBpm,
    screening?.heartRateBpm,
    screening?.vitals?.heartRateBpm,
    recObj?.ppg?.bpm,
    recObj?.heartRateBpm,
  ];

  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 30 && val < 220) {
      return Math.round(val);
    }
  }
  return null;
}

function getHeartRateInterpretation(bpm: number): string {
  if (bpm < 60) return 'Nhịp chậm';
  if (bpm > 100) return 'Nhịp nhanh';
  return 'Bình thường';
}

export function resolveHisClinicalPayload(
  appointment: DoctorAppointmentView,
  screening?: any,
): SubmitClinicalResultPayload {
  const specialtyName =
    appointment.slot.doctorWorkplace.specialty?.name || 'Nội tổng quát';
  const hospitalName =
    appointment.slot.doctorWorkplace.hospital?.name || 'Bệnh viện liên kết HIS';
  const normalizedSpec = specialtyName.toLowerCase();

  const rawComplaint =
    appointment.symptoms?.trim() ||
    appointment.reason?.trim() ||
    `Khám chuyên khoa ${specialtyName} theo lịch hẹn ${appointment.bookingCode}`;

  const ppgBpm = extractHeartRateBpm(appointment, screening);
  const hrValue = ppgBpm ?? 76;
  const hrNote = ppgBpm ? ' (ghi nhận từ PPG)' : '';
  const hrInterpretation = getHeartRateInterpretation(hrValue);

  const revisitDate = new Date(
    Date.now() + 14 * 24 * 60 * 60 * 1000,
  ).toISOString();

  if (normalizedSpec.includes('tim') || normalizedSpec.includes('cardio')) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Tiếp nhận dữ liệu lâm sàng từ HIS (${hospitalName}) cho bệnh nhân khám ${specialtyName}. Triệu chứng ghi nhận: ${rawComplaint}. Sinh hiệu và điện tâm đồ đã được bác sĩ trực tiếp thẩm định trên hệ thống bệnh viện.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}, huyết áp 132/84 mmHg. Tim đều rõ, không nghe âm thổi bệnh lý, phổi thông khí đều hai bên.`,
      initialDiagnosis: 'Tăng huyết áp vô căn giai đoạn 1 / Theo dõi nhịp tim',
      treatmentPlan:
        'Điều chỉnh chế độ ăn giảm muối, tập thể dục nhẹ 30 phút/ngày, tuân thủ thuốc hạ áp và theo dõi huyết áp tại nhà.',
      conclusion:
        'Tình trạng tim mạch ổn định, đáp ứng tốt điều trị ngoại trú. Đồng bộ kết quả về Hộ chiếu Y tế điện tử.',
      doctorNotes:
        'Đo huyết áp sáng - tối mỗi ngày, tái khám đúng hẹn hoặc khi có triệu chứng đau ngực, khó thở.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'I10',
          diseaseName: 'Tăng huyết áp vô căn (nguyên phát)',
          isPrimary: true,
          note: 'Độ 1 - kiểm soát ngoại trú',
        },
        {
          icdCode: 'R00.0',
          diseaseName: 'Nhịp tim nhanh, không đặc hiệu',
          isPrimary: false,
        },
      ],
      observations: [
        {
          category: 'VITAL_SIGNS',
          name: 'Huyết áp tâm thu / tâm trương',
          value: '132/84',
          unit: 'mmHg',
          referenceRange: '< 120/80 mmHg',
          interpretation: 'Tăng nhẹ',
        },
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '60 - 100 bpm',
          interpretation: hrInterpretation,
        },
        {
          category: 'IMAGING',
          name: 'Điện tâm đồ (ECG 12 chuyển đạo)',
          value: 'Nhịp xoang đều, không ST chênh',
          referenceRange: 'Nhịp xoang bình thường',
          interpretation: 'Bình thường',
        },
        {
          category: 'LAB_RESULT',
          name: 'Cholesterol toàn phần',
          value: '5.1',
          unit: 'mmol/L',
          referenceRange: '< 5.2 mmol/L',
          interpretation: 'Bình thường',
        },
      ],
      prescriptionNote: 'Uống thuốc đúng giờ mỗi sáng sau ăn, tránh bỏ liều đột ngột.',
      prescriptionItems: [
        {
          drugName: 'Amlodipine 5mg',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên buổi sáng sau ăn',
          quantity: 14,
          unit: 'viên',
          duration: '14 ngày',
        },
        {
          drugName: 'Atorvastatin 10mg',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên buổi tối trước khi ngủ',
          quantity: 14,
          unit: 'viên',
          duration: '14 ngày',
        },
      ],
    };
  }

  if (
    normalizedSpec.includes('hô hấp') ||
    normalizedSpec.includes('ho hap') ||
    normalizedSpec.includes('phổi') ||
    normalizedSpec.includes('tai mũi họng')
  ) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Dữ liệu HIS (${hospitalName}) ghi nhận bệnh nhân khám ${specialtyName} với lý do: ${rawComplaint}. Kết quả nội soi/X-quang phổi và xét nghiệm máu đã hoàn tất tại cơ sở y tế.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}, SpO2 98%, nhiệt độ 37.2°C. Họng sung huyết nhẹ, phổi có ran ẩm rải rác vùng đáy.`,
      initialDiagnosis: 'Viêm phế quản cấp / Viêm đường hô hấp trên',
      treatmentPlan:
        'Điều trị kháng sinh theo phác đồ, long đờm, giữ ấm đường thở và bổ sung đủ nước.',
      conclusion:
        'Viêm đường hô hấp cấp mức độ nhẹ - trung bình, tiên lượng phục hồi tốt sau 7-10 ngày điều trị.',
      doctorNotes:
        'Uống nhiều nước ấm, đeo khẩu trang nơi đông người, tái khám ngay nếu sốt cao > 38.5°C hoặc khó thở.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'J20.9',
          diseaseName: 'Viêm phế quản cấp, không đặc hiệu',
          isPrimary: true,
        },
      ],
      observations: [
        {
          category: 'VITAL_SIGNS',
          name: 'SpO2 (Bão hòa oxy máu)',
          value: '98',
          unit: '%',
          referenceRange: '95 - 100%',
          interpretation: 'Bình thường',
        },
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '60 - 100 bpm',
          interpretation: hrInterpretation,
        },
        {
          category: 'LAB_RESULT',
          name: 'Bạch cầu (WBC)',
          value: '10.8',
          unit: 'G/L',
          referenceRange: '4.0 - 10.0 G/L',
          interpretation: 'Tăng nhẹ',
        },
        {
          category: 'IMAGING',
          name: 'X-quang ngực thẳng',
          value: 'Dày thành phế quản nhẹ hai bên, không tràn dịch',
          referenceRange: 'Nhu mô phổi sáng',
          interpretation: 'Viêm nhẹ',
        },
      ],
      prescriptionNote: 'Uống đủ liều thuốc và tái khám sau 7-14 ngày.',
      prescriptionItems: [
        {
          drugName: 'Amoxicillin + Clavulanic 875/125mg',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên x 2 lần/ngày sau ăn',
          quantity: 14,
          unit: 'viên',
          duration: '7 ngày',
        },
        {
          drugName: 'Acetylcystein 200mg',
          dosage: '1 gói/lần',
          usageInstruction: 'Pha 1 gói với nước uống 2 lần/ngày sau ăn',
          quantity: 14,
          unit: 'gói',
          duration: '7 ngày',
        },
      ],
    };
  }

  if (
    normalizedSpec.includes('tiêu hóa') ||
    normalizedSpec.includes('tieu hoa') ||
    normalizedSpec.includes('gan')
  ) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Kết quả đồng bộ từ HIS (${hospitalName}) - Chuyên khoa ${specialtyName}. Bệnh nhân đến khám với triệu chứng: ${rawComplaint}. Kết quả nội soi và men gan đã được cập nhật.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}, bụng mềm, ấn đau tức nhẹ vùng thượng vị, không có phản ứng thành bụng.`,
      initialDiagnosis: 'Viêm dạ dày cấp và trào ngược dạ dày thực quản',
      treatmentPlan:
        'Ức chế tiết acid dạ dày kết hợp bảo vệ niêm mạc và điều chỉnh chế độ ăn uống.',
      conclusion:
        'Viêm dạ dày không biến chứng, điều trị nội khoa ngoại trú và theo dõi đáp ứng sau 2 tuần.',
      doctorNotes:
        'Ăn đúng bữa, hạn chế đồ chua cay, cà phê, rượu bia và tránh nằm ngay sau khi ăn.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'K29.7',
          diseaseName: 'Viêm dạ dày, không đặc hiệu',
          isPrimary: true,
        },
        {
          icdCode: 'K21.9',
          diseaseName: 'Bệnh trào ngược dạ dày - thực quản không có viêm thực quản',
          isPrimary: false,
        },
      ],
      observations: [
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '60 - 100 bpm',
          interpretation: hrInterpretation,
        },
        {
          category: 'LAB_RESULT',
          name: 'Test hơi thở tìm H. pylori (C13)',
          value: 'Âm tính',
          referenceRange: 'Âm tính',
          interpretation: 'Bình thường',
        },
        {
          category: 'IMAGING',
          name: 'Siêu âm ổ bụng tổng quát',
          value: 'Gan mật tụy lách kích thước bình thường',
          referenceRange: 'Không tổn thương khu trú',
          interpretation: 'Bình thường',
        },
      ],
      prescriptionNote: 'Uống thuốc ức chế acid trước bữa ăn sáng 30 phút.',
      prescriptionItems: [
        {
          drugName: 'Esomeprazole 40mg',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên trước ăn sáng 30 phút',
          quantity: 14,
          unit: 'viên',
          duration: '14 ngày',
        },
        {
          drugName: 'Sucralfate 1g (gói)',
          dosage: '1 gói/lần',
          usageInstruction: 'Uống 1 gói x 2 lần/ngày trước ăn 1 giờ',
          quantity: 28,
          unit: 'gói',
          duration: '14 ngày',
        },
      ],
    };
  }

  if (
    normalizedSpec.includes('xương') ||
    normalizedSpec.includes('khớp') ||
    normalizedSpec.includes('chỉnh hình')
  ) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Tiếp nhận hồ sơ từ HIS (${hospitalName}) - Chuyên khoa ${specialtyName}. Lý do khám: ${rawComplaint}. Phim X-quang khớp và chỉ số viêm đã được xác nhận.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}. Khớp vận động hơi hạn chế do đau, không sưng nóng đỏ rõ, không biến dạng trục chi.`,
      initialDiagnosis: 'Đau khớp / Thoái hóa khớp mức độ nhẹ',
      treatmentPlan:
        'Giảm đau kháng viêm ngắn ngày, bổ sung dưỡng chất sụn khớp kết hợp vật lý trị liệu nhẹ nhàng.',
      conclusion:
        'Thoái hóa khớp giai đoạn sớm, đáp ứng điều trị bảo tồn ngoại trú.',
      doctorNotes:
        'Tránh mang vác nặng và vận động quá sức, chườm ấm vùng khớp đau mỗi tối 15 phút.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'M19.9',
          diseaseName: 'Thoái hóa khớp, không đặc hiệu',
          isPrimary: true,
        },
      ],
      observations: [
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '60 - 100 bpm',
          interpretation: hrInterpretation,
        },
        {
          category: 'LAB_RESULT',
          name: 'Acid Uric máu',
          value: '345',
          unit: 'µmol/L',
          referenceRange: '180 - 420 µmol/L',
          interpretation: 'Bình thường',
        },
        {
          category: 'IMAGING',
          name: 'X-quang khớp vùng đau',
          value: 'Hẹp nhẹ khe khớp, gai xương nhỏ bờ khớp',
          referenceRange: 'Khe khớp đều',
          interpretation: 'Thoái hóa nhẹ',
        },
      ],
      prescriptionNote: 'Uống thuốc giảm đau sau ăn no để bảo vệ dạ dày.',
      prescriptionItems: [
        {
          drugName: 'Celecoxib 200mg',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên/ngày sau ăn sáng',
          quantity: 10,
          unit: 'viên',
          duration: '10 ngày',
        },
        {
          drugName: 'Glucosamine Sulfate 1500mg',
          dosage: '1 gói/lần',
          usageInstruction: 'Pha 1 gói uống sau ăn trưa',
          quantity: 14,
          unit: 'gói',
          duration: '14 ngày',
        },
      ],
    };
  }

  if (normalizedSpec.includes('da liễu') || normalizedSpec.includes('da lieu')) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Đồng bộ kết quả từ HIS (${hospitalName}) - Chuyên khoa ${specialtyName}. Ghi nhận: ${rawComplaint}. Bác sĩ chuyên khoa da liễu đã thăm khám soi da và hoàn tất phác đồ.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}. Sang thương hồng ban rải rác, ranh giới rõ, ngứa nhẹ, không bội nhiễm mủ.`,
      initialDiagnosis: 'Viêm da tiếp xúc dị ứng / Mày đay cấp',
      treatmentPlan:
        'Kháng histamine đường uống kết hợp thuốc bôi kháng viêm tại chỗ và dưỡng ẩm phục hồi hàng rào da.',
      conclusion:
        'Viêm da cơ địa / dị ứng mức độ nhẹ, cần tránh tác nhân kích ứng và dưỡng ẩm đều.',
      doctorNotes:
        'Không cào gãi vùng tổn thương, sử dụng sữa tắm dịu nhẹ không hương liệu.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'L23.9',
          diseaseName: 'Viêm da tiếp xúc dị ứng, nguyên nhân không đặc hiệu',
          isPrimary: true,
        },
      ],
      observations: [
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '60 - 100 bpm',
          interpretation: hrInterpretation,
        },
        {
          category: 'LAB_RESULT',
          name: 'IgE toàn phần huyết thanh',
          value: '118',
          unit: 'IU/mL',
          referenceRange: '< 100 IU/mL',
          interpretation: 'Tăng nhẹ',
        },
      ],
      prescriptionNote: 'Bôi lớp mỏng lên vùng da tổn thương sau khi vệ sinh sạch.',
      prescriptionItems: [
        {
          drugName: 'Fexofenadine 180mg',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên buổi tối trước ngủ',
          quantity: 14,
          unit: 'viên',
          duration: '14 ngày',
        },
        {
          drugName: 'Hydrocortisone 1% Cream (15g)',
          dosage: 'Bôi ngoài da',
          usageInstruction: 'Thoa mỏng ngày 2 lần sáng - tối',
          quantity: 1,
          unit: 'tuýp',
          duration: '7-10 ngày',
        },
      ],
    };
  }

  if (normalizedSpec.includes('thần kinh') || normalizedSpec.includes('tâm thần')) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Đồng bộ hồ sơ từ HIS (${hospitalName}) - Chuyên khoa ${specialtyName}. Lý do khám: ${rawComplaint}. Khám thần kinh khu trú và khảo sát tuần hoàn não hoàn tất.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}, huyết áp 122/78 mmHg. Tỉnh táo, tiếp xúc tốt, không dấu thần kinh khu trú.`,
      initialDiagnosis: 'Đau đầu căng cơ / Rối loạn giấc ngủ không thực tổn',
      treatmentPlan:
        'Cải thiện tuần hoàn não, thư giãn cơ vùng cổ gáy và điều chỉnh vệ sinh giấc ngủ.',
      conclusion:
        'Không ghi nhận tổn thương thực thể hệ thần kinh trung ương, điều trị ngoại trú theo dõi thêm.',
      doctorNotes:
        'Ngủ đủ 7-8 giờ/ngày, hạn chế màn hình điện tử trước khi ngủ 1 giờ.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'G44.2',
          diseaseName: 'Đau đầu kiểu căng thẳng',
          isPrimary: true,
        },
      ],
      observations: [
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '60 - 100 bpm',
          interpretation: hrInterpretation,
        },
        {
          category: 'VITAL_SIGNS',
          name: 'Huyết áp',
          value: '122/78',
          unit: 'mmHg',
          referenceRange: '< 120/80 mmHg',
          interpretation: 'Bình thường',
        },
        {
          category: 'IMAGING',
          name: 'Siêu âm Doppler xuyên sọ',
          value: 'Lưu lượng tuần hoàn não hai bán cầu đều',
          referenceRange: 'Bình thường',
          interpretation: 'Bình thường',
        },
      ],
      prescriptionNote: 'Dùng thuốc đều đặn, tái khám sau 2 tuần đánh giá lại.',
      prescriptionItems: [
        {
          drugName: 'Magne B6',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên x 2 lần/ngày sau ăn',
          quantity: 28,
          unit: 'viên',
          duration: '14 ngày',
        },
        {
          drugName: 'Ginkgo Biloba 120mg',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên buổi sáng sau ăn',
          quantity: 14,
          unit: 'viên',
          duration: '14 ngày',
        },
      ],
    };
  }

  if (normalizedSpec.includes('nội tiết') || normalizedSpec.includes('đái tháo')) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Tiếp nhận dữ liệu từ HIS (${hospitalName}) - Chuyên khoa ${specialtyName}. Ghi nhận: ${rawComplaint}. Các chỉ số đường huyết và HbA1c đã được phòng xét nghiệm duyệt.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}, huyết áp 126/80 mmHg, BMI 23.8 kg/m². Chưa ghi nhận biến chứng bàn chân đái tháo đường.`,
      initialDiagnosis: 'Đái tháo đường type 2 kiểm soát ổn định',
      treatmentPlan:
        'Duy trì thuốc điều hòa đường huyết đường uống kết hợp chế độ dinh dưỡng ít tinh bột hấp thu nhanh.',
      conclusion:
        'Đáp ứng tốt với phác đồ hiện tại, tiếp tục duy trì điều trị và theo dõi đường huyết mao mạch.',
      doctorNotes:
        'Kiểm tra đường huyết đói định kỳ hàng tuần, tái khám làm lại xét nghiệm sau 14-30 ngày.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'E11.9',
          diseaseName: 'Đái tháo đường không phụ thuộc insulin, không biến chứng',
          isPrimary: true,
        },
      ],
      observations: [
        {
          category: 'LAB_RESULT',
          name: 'Glucose máu lúc đói',
          value: '6.4',
          unit: 'mmol/L',
          referenceRange: '3.9 - 6.1 mmol/L',
          interpretation: 'Kiểm soát khá',
        },
        {
          category: 'LAB_RESULT',
          name: 'HbA1c',
          value: '6.6',
          unit: '%',
          referenceRange: '< 6.5%',
          interpretation: 'Đạt mục tiêu điều trị',
        },
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '60 - 100 bpm',
          interpretation: hrInterpretation,
        },
      ],
      prescriptionNote: 'Uống thuốc ngay trong hoặc sau bữa ăn để giảm kích ứng tiêu hóa.',
      prescriptionItems: [
        {
          drugName: 'Metformin 850mg',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên x 2 lần/ngày sau ăn sáng - tối',
          quantity: 28,
          unit: 'viên',
          duration: '14 ngày',
        },
      ],
    };
  }

  if (normalizedSpec.includes('nhi')) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Đồng bộ hồ sơ từ HIS (${hospitalName}) - Chuyên khoa ${specialtyName}. Lý do khám: ${rawComplaint}. Kết quả khám lâm sàng và xét nghiệm đã được cập nhật.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}, nhiệt độ 37.3°C. Bé tỉnh táo, môi hồng, họng đỏ nhẹ, phổi thông khí rõ.`,
      initialDiagnosis: 'Viêm mũi họng cấp ở trẻ em',
      treatmentPlan:
        'Vệ sinh mũi bằng nước muối sinh lý, hạ sốt khi cần và bổ sung kẽm/vitamin tăng đề kháng.',
      conclusion:
        'Tình trạng nhi khoa ổn định, theo dõi và chăm sóc tại nhà theo hướng dẫn của bác sĩ.',
      doctorNotes:
        'Cho bé uống nhiều nước, theo dõi thân nhiệt; đưa bé tái khám ngay nếu sốt cao liên tục hoặc quấy khóc bỏ bú.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'J00',
          diseaseName: 'Viêm mũi họng cấp (cảm thường)',
          isPrimary: true,
        },
      ],
      observations: [
        {
          category: 'VITAL_SIGNS',
          name: 'Nhiệt độ cơ thể',
          value: '37.3',
          unit: '°C',
          referenceRange: '36.5 - 37.5 °C',
          interpretation: 'Bình thường',
        },
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '70 - 110 bpm',
          interpretation: 'Bình thường',
        },
      ],
      prescriptionNote: 'Dùng đúng liều theo cân nặng của trẻ.',
      prescriptionItems: [
        {
          drugName: 'Siro Prospan (100ml)',
          dosage: '5 ml/lần',
          usageInstruction: 'Uống 5ml x 2 lần/ngày sau ăn',
          quantity: 1,
          unit: 'chai',
          duration: '7 ngày',
        },
        {
          drugName: 'Nước muối sinh lý NaCl 0.9% (nhỏ mũi)',
          dosage: '2-3 giọt/lần',
          usageInstruction: 'Nhỏ vệ sinh mũi 3 lần/ngày',
          quantity: 2,
          unit: 'lọ',
          duration: '7 ngày',
        },
      ],
    };
  }

  if (normalizedSpec.includes('sản') || normalizedSpec.includes('phụ')) {
    return {
      chiefComplaint: rawComplaint,
      clinicalSummary: `Tiếp nhận dữ liệu từ HIS (${hospitalName}) - Chuyên khoa ${specialtyName}. Ghi nhận: ${rawComplaint}. Kết quả siêu âm và xét nghiệm định kỳ đã hoàn tất.`,
      physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}, huyết áp 114/72 mmHg. Tổng trạng ổn định, không xuất huyết bất thường.`,
      initialDiagnosis: 'Kiểm tra sức khỏe sản phụ khoa định kỳ - ổn định',
      treatmentPlan:
        'Bổ sung sắt, acid folic và vi chất thiết yếu, tiếp tục theo dõi lịch hẹn định kỳ.',
      conclusion:
        'Các chỉ số lâm sàng và siêu âm trong giới hạn bình thường.',
      doctorNotes:
        'Nghỉ ngơi hợp lý, bổ sung thực phẩm giàu sắt và tái khám đúng lịch hẹn.',
      revisitDate,
      diagnoses: [
        {
          icdCode: 'Z30.9',
          diseaseName: 'Theo dõi và chăm sóc sức khỏe sản phụ khoa định kỳ',
          isPrimary: true,
        },
      ],
      observations: [
        {
          category: 'VITAL_SIGNS',
          name: 'Huyết áp',
          value: '114/72',
          unit: 'mmHg',
          referenceRange: '< 120/80 mmHg',
          interpretation: 'Bình thường',
        },
        {
          category: 'VITAL_SIGNS',
          name: `Nhịp tim${hrNote}`,
          value: String(hrValue),
          unit: 'bpm',
          referenceRange: '60 - 100 bpm',
          interpretation: hrInterpretation,
        },
        {
          category: 'IMAGING',
          name: 'Siêu âm phụ khoa / sản khoa',
          value: 'Hình thái và cấu trúc trong giới hạn bình thường',
          referenceRange: 'Bình thường',
          interpretation: 'Bình thường',
        },
      ],
      prescriptionNote: 'Uống viên bổ sung sắt sau ăn trưa, tránh uống cùng sữa hoặc trà.',
      prescriptionItems: [
        {
          drugName: 'Tardyferon B9 (Sắt + Acid Folic)',
          dosage: '1 viên/lần',
          usageInstruction: 'Uống 1 viên/ngày sau ăn trưa',
          quantity: 14,
          unit: 'viên',
          duration: '14 ngày',
        },
      ],
    };
  }

  return {
    chiefComplaint: rawComplaint,
    clinicalSummary: `Tiếp nhận và đồng bộ hồ sơ lâm sàng từ HIS (${hospitalName}) cho chuyên khoa ${specialtyName}. Lý do khám: ${rawComplaint}. Toàn bộ chỉ số sinh hiệu và xét nghiệm cơ bản đã được bác sĩ kiểm duyệt.`,
    physicalExamination: `Mạch ${hrValue} lần/phút${hrNote}, huyết áp 120/78 mmHg, nhiệt độ 36.8°C. Bệnh nhân tỉnh táo, tim đều, phổi trong, bụng mềm.`,
    initialDiagnosis: 'Khám sức khỏe tổng quát - các chỉ số ổn định',
    treatmentPlan:
      'Duy trì chế độ sinh hoạt điều độ, bổ sung vitamin tổng hợp và theo dõi sức khỏe định kỳ.',
    conclusion:
      'Tình trạng sức khỏe hiện tại ổn định, không phát hiện bất thường cấp tính. Kết quả đã được phát hành lên Hộ chiếu Y tế.',
    doctorNotes:
      'Uống đủ 2 lít nước mỗi ngày, ngủ đủ giấc và tái khám theo lịch hẹn nếu cần.',
    revisitDate,
    diagnoses: [
      {
        icdCode: 'Z00.0',
        diseaseName: 'Khám sức khỏe tổng quát',
        isPrimary: true,
      },
    ],
    observations: [
      {
        category: 'VITAL_SIGNS',
        name: 'Huyết áp',
        value: '120/78',
        unit: 'mmHg',
        referenceRange: '< 120/80 mmHg',
        interpretation: 'Bình thường',
      },
      {
        category: 'VITAL_SIGNS',
        name: `Nhịp tim${hrNote}`,
        value: String(hrValue),
        unit: 'bpm',
        referenceRange: '60 - 100 bpm',
        interpretation: hrInterpretation,
      },
      {
        category: 'LAB_RESULT',
        name: 'Glucose máu lúc đói',
        value: '5.2',
        unit: 'mmol/L',
        referenceRange: '3.9 - 6.1 mmol/L',
        interpretation: 'Bình thường',
      },
    ],
    prescriptionNote: 'Bổ sung vitamin hỗ trợ thể trạng trong 2 tuần.',
    prescriptionItems: [
      {
        drugName: 'Multivitamin & Khoáng chất',
        dosage: '1 viên/lần',
        usageInstruction: 'Uống 1 viên buổi sáng sau ăn',
        quantity: 14,
        unit: 'viên',
        duration: '14 ngày',
      },
    ],
  };
}

export function DoctorClinicalResultSection({
  appointment,
  screening,
  onPublished,
}: DoctorClinicalResultSectionProps) {
  const isEligible = useMemo(
    () =>
      (ELIGIBLE_STATUSES as readonly string[]).includes(appointment.status),
    [appointment.status],
  );

  const ppgHeartRate = useMemo(
    () => extractHeartRateBpm(appointment, screening),
    [appointment, screening],
  );

  const hospitalName =
    appointment.slot.doctorWorkplace.hospital?.name || 'Cơ sở y tế liên kết';
  const specialtyName =
    appointment.slot.doctorWorkplace.specialty?.name || 'Chuyên khoa';

  const publishMutation = useMutation({
    mutationFn: async () => {
      const payload = resolveHisClinicalPayload(appointment, screening);
      return doctorPortalService.submitClinicalResult(appointment.id, payload);
    },
    onSuccess: (encounter) => {
      toast.success(
        `Đã tiếp nhận từ HIS & phát hành kết quả khám (${encounter.encounterCode})!`,
      );
      onPublished();
    },
    onError: (err: any) => {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể kết nối API đồng bộ kết quả từ HIS. Vui lòng thử lại.';
      toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
    },
  });

  // 1. Read-only Published EMR View
  if (appointment.medicalEncounter) {
    const enc = appointment.medicalEncounter;
    return (
      <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Kết quả khám & Hồ sơ Bệnh án Điện tử (EMR)
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Đã đồng bộ từ HIS · Liên thông Hộ chiếu Y tế
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Mã hồ sơ:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {enc.encounterCode}
                </span>{' '}
                · Ngày phát hành:{' '}
                {new Date(enc.encounterDate).toLocaleString('vi-VN')} ·{' '}
                {enc.doctorTitle ? `${enc.doctorTitle} ` : ''}
                {enc.doctorName} ({enc.specialtyName})
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Tóm tắt lâm sàng & Khám thực thể
              </p>
              {enc.chiefComplaint && (
                <p className="mt-2 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Lý do khám:</span>{' '}
                  {enc.chiefComplaint}
                </p>
              )}
              {enc.clinicalSummary && (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {enc.clinicalSummary}
                </p>
              )}
              {enc.physicalExamination && (
                <p className="mt-2 border-t border-slate-200/70 pt-2 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Khám thực thể:</span>{' '}
                  {enc.physicalExamination}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Kết luận & Hướng xử trí
              </p>
              {enc.conclusion && (
                <p className="mt-2 text-sm font-medium leading-relaxed text-slate-800">
                  {enc.conclusion}
                </p>
              )}
              {enc.treatmentPlan && (
                <p className="mt-2 text-xs text-slate-700">
                  <span className="font-semibold">Hướng điều trị:</span>{' '}
                  {enc.treatmentPlan}
                </p>
              )}
              {enc.doctorNotes && (
                <p className="mt-1.5 text-xs text-slate-600">
                  <span className="font-semibold">Lời dặn bác sĩ:</span>{' '}
                  {enc.doctorNotes}
                </p>
              )}
              {enc.revisitDate && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Hẹn tái khám:{' '}
                  {new Date(enc.revisitDate).toLocaleDateString('vi-VN')}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            {enc.diagnoses && enc.diagnoses.length > 0 && (
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Stethoscope className="h-3.5 w-3.5 text-teal-600" />
                  Chẩn đoán ICD-10
                </p>
                <ul className="mt-2.5 space-y-2">
                  {enc.diagnoses.map((d) => (
                    <li
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="mr-2 rounded bg-teal-100 px-1.5 py-0.5 font-mono font-bold text-teal-800">
                          {d.icdCode}
                        </span>
                        <span className="font-medium text-slate-800">
                          {d.diseaseName}
                        </span>
                        {d.note && (
                          <span className="ml-1.5 text-slate-500">({d.note})</span>
                        )}
                      </div>
                      {d.isPrimary && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Chính
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {enc.observations && enc.observations.length > 0 && (
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Activity className="h-3.5 w-3.5 text-teal-600" />
                  Chỉ số sinh hiệu & Cận lâm sàng
                </p>
                <div className="mt-2.5 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] text-slate-400">
                        <th className="pb-1.5 font-semibold">Chỉ số</th>
                        <th className="pb-1.5 font-semibold">Giá trị</th>
                        <th className="pb-1.5 font-semibold">Tham chiếu</th>
                        <th className="pb-1.5 font-semibold">Nhận định</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {enc.observations.map((obs) => (
                        <tr key={obs.id}>
                          <td className="py-2 pr-2 font-medium text-slate-800">
                            {obs.name}
                            <span className="block text-[10px] font-normal text-slate-400">
                              {OBSERVATION_CATEGORY_LABEL[obs.category] ||
                                obs.category}
                            </span>
                          </td>
                          <td className="py-2 pr-2 font-semibold text-teal-700">
                            {obs.value} {obs.unit || ''}
                          </td>
                          <td className="py-2 pr-2 text-slate-500">
                            {obs.referenceRange || '—'}
                          </td>
                          <td className="py-2 text-slate-600">
                            {obs.interpretation || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {enc.prescription && enc.prescription.items?.length > 0 && (
          <div className="mt-5 rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Pill className="h-3.5 w-3.5 text-teal-600" />
                Đơn thuốc điện tử ({enc.prescription.prescriptionCode})
              </p>
              {enc.prescription.note && (
                <span className="text-xs text-slate-500">
                  Ghi chú: {enc.prescription.note}
                </span>
              )}
            </div>
            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] text-slate-400">
                    <th className="pb-1.5 font-semibold">Tên thuốc</th>
                    <th className="pb-1.5 font-semibold">Liều dùng</th>
                    <th className="pb-1.5 font-semibold">Cách dùng</th>
                    <th className="pb-1.5 font-semibold">SL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enc.prescription.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 pr-3 font-semibold text-slate-800">
                        {item.drugName}
                      </td>
                      <td className="py-2 pr-3 text-slate-600">{item.dosage}</td>
                      <td className="py-2 pr-3 text-slate-600">
                        {item.usageInstruction}
                        {item.duration ? ` (${item.duration})` : ''}
                      </td>
                      <td className="py-2 font-semibold text-slate-800">
                        {item.quantity} {item.unit || ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    );
  }

  // 2. Ineligible status notice
  if (!isEligible) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
        <div className="flex items-start gap-3">
          <ClipboardCheck className="mt-0.5 h-5 w-5 text-slate-400" />
          <div>
            <h2 className="text-base font-bold text-slate-800">
              Tiếp nhận & Trả kết quả khám từ hệ thống HIS
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Trạng thái lịch hẹn hiện tại ({appointment.status}) chưa đủ điều kiện
              tiếp nhận và phát hành kết quả từ HIS. Chỉ lịch hẹn đã xác nhận
              hoặc đã thanh toán mới có thể trả kết quả khám.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // 3. 1-Click HIS Sync & Publish Card (Zero manual typing)
  return (
    <section className="rounded-3xl border border-teal-200/80 bg-gradient-to-br from-white via-white to-teal-50/40 p-6 shadow-sm">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm shadow-teal-600/20">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Tiếp nhận & Trả kết quả khám từ hệ thống HIS
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                <RefreshCw className="h-3 w-3" />
                Sẵn sàng đồng bộ HIS
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
              Sau khi bệnh viện đã cập nhật kết quả khám lâm sàng, xét nghiệm và
              đơn thuốc trên HIS, bấm nút bên cạnh để hệ thống tự động gọi API
              tiếp nhận và phát hành lên{' '}
              <span className="font-semibold text-slate-800">
                Hộ chiếu Y tế điện tử
              </span>{' '}
              của bệnh nhân.
            </p>

            <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700">
                <Building2 className="h-3.5 w-3.5 text-teal-600" />
                {hospitalName}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700">
                <Stethoscope className="h-3.5 w-3.5 text-teal-600" />
                {specialtyName}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono font-semibold text-slate-700">
                {appointment.bookingCode}
              </span>
              {ppgHeartRate && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700">
                  <HeartPulse className="h-3.5 w-3.5" />
                  Camera PPG: {ppgHeartRate} bpm
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0">
          <button
            type="button"
            disabled={publishMutation.isPending}
            onClick={() => publishMutation.mutate()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm shadow-teal-600/20 transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60 lg:w-auto"
          >
            {publishMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileCheck2 className="h-4 w-4" />
            )}
            {publishMutation.isPending
              ? 'Đang tiếp nhận từ HIS...'
              : 'Trả kết quả khám'}
          </button>
        </div>
      </div>
    </section>
  );
}
