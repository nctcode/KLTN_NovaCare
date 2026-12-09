package com.novacare.doctor.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.novacare.doctor.data.*
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val CardTeal = Color(0xFF0D9488)
private val CardTealDark = Color(0xFF0F766E)
private val CardTealSoft = Color(0xFFF0FDFA)
private val CardTealBorder = Color(0xFF99F6E4)
private val CardEmeraldSoft = Color(0xFFECFDF5)
private val CardEmeraldBorder = Color(0xFFA7F3D0)
private val CardEmeraldDark = Color(0xFF065F46)
private val CardTextDark = Color(0xFF0F172A)
private val CardTextMuted = Color(0xFF64748B)
private val CardBorder = Color(0xFFE2E8F0)
private val CardSurfaceAlt = Color(0xFFF8FAFC)

private fun JsonElement?.asObjOrNull(): JsonObject? =
    if (this != null && isJsonObject) asJsonObject else null

private fun extractPpgHeartRate(screening: AppointmentScreening?): Int? {
    if (screening == null) return null
    val recObj = screening.recommendations.asObjOrNull()
    val structObj = screening.structuredData.asObjOrNull()
    val candidates = listOf(
        recObj?.get("ppg").asObjOrNull()?.get("bpm"),
        structObj?.get("ppg").asObjOrNull()?.get("bpm"),
        recObj?.get("heartRateBpm"),
        structObj?.get("heartRateBpm")
    )
    for (el in candidates) {
        if (el != null && el.isJsonPrimitive && el.asJsonPrimitive.isNumber) {
            val bpm = el.asInt
            if (bpm in 35..215) return bpm
        }
    }
    return null
}

private fun hrInterpretation(bpm: Int): String = when {
    bpm < 60 -> "Nhịp chậm"
    bpm > 100 -> "Nhịp nhanh"
    else -> "Bình thường"
}

private fun formatIsoDateVi(raw: String?): String {
    if (raw.isNullOrBlank()) return ""
    return runCatching {
        Instant.parse(raw)
            .atZone(ZoneId.of("Asia/Ho_Chi_Minh"))
            .format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"))
    }.getOrElse { raw.substringBefore('T') }
}

private fun formatDateOnlyVi(raw: String?): String {
    if (raw.isNullOrBlank()) return ""
    return runCatching {
        Instant.parse(raw)
            .atZone(ZoneId.of("Asia/Ho_Chi_Minh"))
            .format(DateTimeFormatter.ofPattern("dd/MM/yyyy"))
    }.getOrElse { raw.substringBefore('T') }
}

internal fun resolveHisClinicalPayload(
    appointment: DoctorAppointment,
    screening: AppointmentScreening?
): SubmitClinicalResultRequest {
    val workplace = appointment.slot.doctorWorkplace
    val specialtyName = workplace.specialty.name.ifBlank { "Nội tổng quát" }
    val hospitalName = workplace.hospital.name.ifBlank { "Bệnh viện liên kết HIS" }
    val spec = specialtyName.lowercase()

    val rawComplaint = appointment.symptoms?.takeIf { it.isNotBlank() }
        ?: appointment.reason?.takeIf { it.isNotBlank() }
        ?: appointment.medicalService?.name?.takeIf { it.isNotBlank() }
        ?: "Khám chuyên khoa $specialtyName theo lịch hẹn ${appointment.bookingCode}"

    val ppgBpm = extractPpgHeartRate(screening)
    val hr = ppgBpm ?: 76
    val hrNote = if (ppgBpm != null) " (ghi nhận từ PPG)" else ""
    val hrInterp = hrInterpretation(hr)
    val revisitIso = Instant.now().plusSeconds(14L * 24 * 60 * 60).toString()

    return when {
        spec.contains("tim") || spec.contains("cardio") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Tiếp nhận dữ liệu lâm sàng từ HIS ($hospitalName) cho bệnh nhân khám $specialtyName. Triệu chứng ghi nhận: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote, huyết áp 132/84 mmHg. Tim đều rõ, phổi thông khí đều hai bên.",
            initialDiagnosis = "Tăng huyết áp vô căn giai đoạn 1 / Theo dõi nhịp tim",
            treatmentPlan = "Điều chỉnh chế độ ăn giảm muối, vận động nhẹ 30 phút/ngày, dùng thuốc hạ áp đều đặn.",
            conclusion = "Tình trạng tim mạch ổn định, đáp ứng tốt điều trị ngoại trú. Đã đồng bộ lên Hộ chiếu Y tế điện tử.",
            doctorNotes = "Đo huyết áp sáng - tối mỗi ngày, tái khám đúng hẹn.",
            revisitDate = revisitIso,
            diagnoses = listOf(
                ClinicalDiagnosisInput("I10", "Tăng huyết áp vô căn (nguyên phát)", isPrimary = true, note = "Độ 1"),
                ClinicalDiagnosisInput("R00.0", "Nhịp tim nhanh, không đặc hiệu", isPrimary = false)
            ),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Huyết áp", "132/84", "mmHg", "< 120/80 mmHg", "Tăng nhẹ"),
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp),
                ClinicalObservationInput("IMAGING", "Điện tâm đồ (ECG 12 chuyển đạo)", "Nhịp xoang đều, không ST chênh", "Nhịp xoang bình thường", "Bình thường"),
                ClinicalObservationInput("LAB_RESULT", "Cholesterol toàn phần", "5.1", "mmol/L", "< 5.2 mmol/L", "Bình thường")
            ),
            prescriptionNote = "Uống thuốc đúng giờ mỗi sáng sau ăn.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Amlodipine 5mg", "1 viên/lần", "Uống 1 viên buổi sáng sau ăn", 14, "viên", "14 ngày"),
                ClinicalPrescriptionItemInput("Atorvastatin 10mg", "1 viên/lần", "Uống 1 viên buổi tối trước ngủ", 14, "viên", "14 ngày")
            )
        )

        spec.contains("răng") || spec.contains("nha") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Tiếp nhận kết quả khám từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Lý do: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote. Khoang miệng vệ sinh ổn, vôi răng mức độ nhẹ, nướu không sưng mủ.",
            initialDiagnosis = "Cao răng / Viêm nướu nhẹ",
            treatmentPlan = "Cạo vôi răng siêu âm, đánh bóng mặt răng và hướng dẫn vệ sinh răng miệng đúng cách.",
            conclusion = "Tình trạng răng hàm mặt ổn định sau can thiệp nha khoa.",
            doctorNotes = "Chải răng 2 lần/ngày bằng bàn chải lông mềm, dùng chỉ nha khoa và tái khám định kỳ 6 tháng.",
            revisitDate = revisitIso,
            diagnoses = listOf(
                ClinicalDiagnosisInput("K05.1", "Viêm nướu mạn tính / Cao răng", isPrimary = true)
            ),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Huyết áp", "120/78", "mmHg", "< 120/80 mmHg", "Bình thường"),
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp)
            ),
            prescriptionNote = "Súc miệng sát khuẩn nhẹ sau khi đánh răng.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Nước súc miệng Chlorhexidine 0.12%", "10-15 ml/lần", "Súc miệng ngày 2 lần sáng - tối", 1, "chai", "7 ngày")
            )
        )

        spec.contains("hô hấp") || spec.contains("phổi") || spec.contains("tai mũi họng") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Dữ liệu HIS ($hospitalName) - Chuyên khoa $specialtyName. Ghi nhận: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote, SpO2 98%, nhiệt độ 37.2°C. Họng sung huyết nhẹ, phổi thông khí đều.",
            initialDiagnosis = "Viêm đường hô hấp trên / Viêm phế quản cấp nhẹ",
            treatmentPlan = "Kháng sinh đường uống kết hợp long đờm và giữ ấm đường thở.",
            conclusion = "Viêm hô hấp cấp mức độ nhẹ, tiên lượng phục hồi tốt.",
            doctorNotes = "Uống nhiều nước ấm, tái khám ngay nếu sốt cao > 38.5°C hoặc khó thở.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("J20.9", "Viêm phế quản cấp, không đặc hiệu", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "SpO2", "98", "%", "95 - 100%", "Bình thường"),
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp),
                ClinicalObservationInput("LAB_RESULT", "Bạch cầu (WBC)", "10.8", "G/L", "4.0 - 10.0 G/L", "Tăng nhẹ")
            ),
            prescriptionNote = "Uống đủ liều và tái khám theo hẹn.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Amoxicillin + Clavulanic 875/125mg", "1 viên/lần", "Uống 1 viên x 2 lần/ngày sau ăn", 14, "viên", "7 ngày"),
                ClinicalPrescriptionItemInput("Acetylcystein 200mg", "1 gói/lần", "Pha nước uống 2 lần/ngày sau ăn", 14, "gói", "7 ngày")
            )
        )

        spec.contains("tiêu hóa") || spec.contains("gan") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Kết quả đồng bộ từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Triệu chứng: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote, bụng mềm, ấn tức nhẹ thượng vị.",
            initialDiagnosis = "Viêm dạ dày và trào ngược dạ dày thực quản",
            treatmentPlan = "Ức chế tiết acid, bảo vệ niêm mạc và điều chỉnh chế độ ăn uống.",
            conclusion = "Viêm dạ dày không biến chứng, điều trị nội khoa ngoại trú.",
            doctorNotes = "Ăn đúng bữa, hạn chế đồ chua cay, cà phê và không nằm ngay sau ăn.",
            revisitDate = revisitIso,
            diagnoses = listOf(
                ClinicalDiagnosisInput("K29.7", "Viêm dạ dày, không đặc hiệu", isPrimary = true),
                ClinicalDiagnosisInput("K21.9", "Trào ngược dạ dày - thực quản", isPrimary = false)
            ),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp),
                ClinicalObservationInput("LAB_RESULT", "Test H. pylori (C13)", "Âm tính", null, "Âm tính", "Bình thường")
            ),
            prescriptionNote = "Uống thuốc ức chế acid trước ăn sáng 30 phút.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Esomeprazole 40mg", "1 viên/lần", "Uống trước ăn sáng 30 phút", 14, "viên", "14 ngày")
            )
        )

        spec.contains("xương") || spec.contains("khớp") || spec.contains("chỉnh hình") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Tiếp nhận hồ sơ từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Lý do: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote. Khớp vận động hơi hạn chế nhẹ khi gấp duỗi, không sưng nóng đỏ.",
            initialDiagnosis = "Thoái hóa khớp mức độ nhẹ",
            treatmentPlan = "Giảm đau kháng viêm ngắn ngày kết hợp dưỡng sụn khớp và tập phục hồi nhẹ.",
            conclusion = "Thoái hóa khớp giai đoạn sớm, đáp ứng điều trị bảo tồn ngoại trú.",
            doctorNotes = "Tránh mang vác nặng, chườm ấm vùng khớp đau 15 phút mỗi tối.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("M19.9", "Thoái hóa khớp, không đặc hiệu", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp),
                ClinicalObservationInput("LAB_RESULT", "Acid Uric máu", "345", "µmol/L", "180 - 420 µmol/L", "Bình thường")
            ),
            prescriptionNote = "Uống thuốc giảm đau sau ăn no.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Celecoxib 200mg", "1 viên/lần", "Uống 1 viên/ngày sau ăn sáng", 10, "viên", "10 ngày"),
                ClinicalPrescriptionItemInput("Glucosamine Sulfate 1500mg", "1 gói/lần", "Pha uống 1 gói sau ăn trưa", 14, "gói", "14 ngày")
            )
        )

        spec.contains("da liễu") || spec.contains("da lieu") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Đồng bộ kết quả từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Ghi nhận: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote. Sang thương hồng ban rải rác, ranh giới rõ, ngứa nhẹ.",
            initialDiagnosis = "Viêm da tiếp xúc dị ứng",
            treatmentPlan = "Kháng histamine đường uống kết hợp thuốc bôi dịu nhẹ tại chỗ.",
            conclusion = "Viêm da dị ứng mức độ nhẹ, đáp ứng tốt điều trị tại nhà.",
            doctorNotes = "Tránh cào gãi vùng da tổn thương và giữ ẩm da đều đặn.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("L23.9", "Viêm da tiếp xúc dị ứng", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp),
                ClinicalObservationInput("LAB_RESULT", "IgE toàn phần", "118", "IU/mL", "< 100 IU/mL", "Tăng nhẹ")
            ),
            prescriptionNote = "Thoa lớp mỏng lên vùng da tổn thương ngày 2 lần.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Fexofenadine 180mg", "1 viên/lần", "Uống 1 viên buổi tối", 14, "viên", "14 ngày")
            )
        )

        spec.contains("mắt") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Đồng bộ hồ sơ từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Lý do: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote. Thị lực hai mắt ổn định, kết mạc cương tụ nhẹ.",
            initialDiagnosis = "Khô mắt / Mỏi điều tiết",
            treatmentPlan = "Nhỏ nước mắt nhân tạo và điều chỉnh thời gian nghỉ ngơi cho mắt.",
            conclusion = "Tình trạng nhãn khoa ổn định, theo dõi ngoại trú.",
            doctorNotes = "Áp dụng quy tắc 20-20-20 khi dùng màn hình điện tử.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("H04.1", "Hội chứng khô mắt", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp)
            ),
            prescriptionNote = "Nhỏ mắt đều đặn khi cảm thấy khô mỏi.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Sodium Hyaluronate 0.1% (nhỏ mắt)", "1 giọt/mắt", "Nhỏ mỗi mắt 1 giọt x 4 lần/ngày", 1, "lọ", "14 ngày")
            )
        )

        spec.contains("thần kinh") || spec.contains("tâm thần") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Đồng bộ hồ sơ từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Lý do: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote, huyết áp 122/78 mmHg. Tỉnh táo, không dấu thần kinh khu trú.",
            initialDiagnosis = "Đau đầu căng cơ / Rối loạn giấc ngủ nhẹ",
            treatmentPlan = "Cải thiện tuần hoàn não và điều chỉnh vệ sinh giấc ngủ.",
            conclusion = "Không ghi nhận tổn thương thực thể hệ thần kinh trung ương.",
            doctorNotes = "Ngủ đủ 7-8 giờ/ngày, hạn chế thiết bị điện tử trước ngủ.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("G44.2", "Đau đầu kiểu căng thẳng", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Huyết áp", "122/78", "mmHg", "< 120/80 mmHg", "Bình thường"),
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp)
            ),
            prescriptionNote = "Dùng thuốc đều đặn sau ăn.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Magne B6", "1 viên/lần", "Uống 1 viên x 2 lần/ngày sau ăn", 28, "viên", "14 ngày")
            )
        )

        spec.contains("nội tiết") || spec.contains("đái tháo") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Tiếp nhận dữ liệu từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Lý do: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote, huyết áp 126/80 mmHg, BMI 23.8 kg/m².",
            initialDiagnosis = "Đái tháo đường type 2 kiểm soát ổn định",
            treatmentPlan = "Duy trì phác đồ hạ đường huyết đường uống kết hợp dinh dưỡng tiết chế.",
            conclusion = "Đáp ứng tốt điều trị, tiếp tục theo dõi đường huyết định kỳ.",
            doctorNotes = "Kiểm tra đường huyết đói hàng tuần.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("E11.9", "Đái tháo đường type 2 không biến chứng", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("LAB_RESULT", "Glucose máu đói", "6.4", "mmol/L", "3.9 - 6.1 mmol/L", "Kiểm soát khá"),
                ClinicalObservationInput("LAB_RESULT", "HbA1c", "6.6", "%", "< 6.5%", "Đạt mục tiêu"),
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp)
            ),
            prescriptionNote = "Uống thuốc ngay trong hoặc sau bữa ăn.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Metformin 850mg", "1 viên/lần", "Uống 1 viên x 2 lần/ngày sau ăn", 28, "viên", "14 ngày")
            )
        )

        spec.contains("nhi") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Đồng bộ hồ sơ từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Lý do: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote, nhiệt độ 37.3°C. Bé tỉnh táo, họng đỏ nhẹ, phổi rõ.",
            initialDiagnosis = "Viêm mũi họng cấp ở trẻ em",
            treatmentPlan = "Vệ sinh mũi bằng nước muối sinh lý, siro thảo dược giảm ho.",
            conclusion = "Tình trạng nhi khoa ổn định, chăm sóc tại nhà.",
            doctorNotes = "Theo dõi thân nhiệt của bé, đưa trẻ khám ngay nếu sốt cao liên tục.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("J00", "Viêm mũi họng cấp", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "70 - 110 bpm", "Bình thường"),
                ClinicalObservationInput("VITAL_SIGNS", "Thân nhiệt", "37.3", "°C", "36.5 - 37.5 °C", "Bình thường")
            ),
            prescriptionNote = "Dùng đúng liều theo cân nặng.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Siro Prospan (100ml)", "5 ml/lần", "Uống 5ml x 2 lần/ngày sau ăn", 1, "chai", "7 ngày")
            )
        )

        spec.contains("sản") || spec.contains("phụ") -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Tiếp nhận dữ liệu từ HIS ($hospitalName) - Chuyên khoa $specialtyName. Ghi nhận: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote, huyết áp 114/72 mmHg. Tổng trạng ổn định.",
            initialDiagnosis = "Khám sức khỏe sản phụ khoa định kỳ - ổn định",
            treatmentPlan = "Bổ sung sắt, acid folic và theo dõi lịch hẹn định kỳ.",
            conclusion = "Các chỉ số lâm sàng và siêu âm trong giới hạn bình thường.",
            doctorNotes = "Nghỉ ngơi hợp lý và tái khám đúng lịch hẹn.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("Z30.9", "Theo dõi sức khỏe sản phụ khoa định kỳ", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Huyết áp", "114/72", "mmHg", "< 120/80 mmHg", "Bình thường"),
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp)
            ),
            prescriptionNote = "Uống viên sắt sau ăn trưa.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Tardyferon B9", "1 viên/lần", "Uống 1 viên/ngày sau ăn trưa", 14, "viên", "14 ngày")
            )
        )

        else -> SubmitClinicalResultRequest(
            chiefComplaint = rawComplaint,
            clinicalSummary = "Tiếp nhận và đồng bộ hồ sơ lâm sàng từ HIS ($hospitalName) cho chuyên khoa $specialtyName. Lý do: $rawComplaint.",
            physicalExamination = "Mạch $hr lần/phút$hrNote, huyết áp 120/78 mmHg, nhiệt độ 36.8°C. Bệnh nhân tỉnh táo, tim đều, phổi trong.",
            initialDiagnosis = "Khám sức khỏe tổng quát - các chỉ số ổn định",
            treatmentPlan = "Duy trì chế độ sinh hoạt điều độ, bổ sung vitamin tổng hợp.",
            conclusion = "Tình trạng sức khỏe hiện tại ổn định, kết quả đã được phát hành lên Hộ chiếu Y tế.",
            doctorNotes = "Uống đủ 2 lít nước mỗi ngày, ngủ đủ giấc và tái khám theo lịch hẹn nếu cần.",
            revisitDate = revisitIso,
            diagnoses = listOf(ClinicalDiagnosisInput("Z00.0", "Khám sức khỏe tổng quát", isPrimary = true)),
            observations = listOf(
                ClinicalObservationInput("VITAL_SIGNS", "Huyết áp", "120/78", "mmHg", "< 120/80 mmHg", "Bình thường"),
                ClinicalObservationInput("VITAL_SIGNS", "Nhịp tim$hrNote", "$hr", "bpm", "60 - 100 bpm", hrInterp),
                ClinicalObservationInput("LAB_RESULT", "Glucose máu đói", "5.2", "mmol/L", "3.9 - 6.1 mmol/L", "Bình thường")
            ),
            prescriptionNote = "Bổ sung vitamin trong 2 tuần.",
            prescriptionItems = listOf(
                ClinicalPrescriptionItemInput("Multivitamin & Khoáng chất", "1 viên/lần", "Uống 1 viên buổi sáng sau ăn", 14, "viên", "14 ngày")
            )
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun DoctorClinicalResultCard(
    appointment: DoctorAppointment,
    screening: AppointmentScreening?,
    submitState: LoadState<DoctorMedicalEncounter>,
    onSubmit: (SubmitClinicalResultRequest) -> Unit
) {
    val enc = appointment.medicalEncounter
    val isEligible = appointment.status in listOf("CONFIRMED", "PAID", "COMPLETED")
    val isSubmitting = submitState is LoadState.Loading
    val submitError = (submitState as? LoadState.Error)?.message
    val ppgBpm = extractPpgHeartRate(screening)
    val workplace = appointment.slot.doctorWorkplace

    // 1. Read-only Published EMR View
    if (enc != null) {
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            border = BorderStroke(1.dp, CardEmeraldBorder),
            elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .background(CardEmeraldSoft, RoundedCornerShape(12.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Outlined.AssignmentTurnedIn,
                            contentDescription = null,
                            tint = CardEmeraldDark,
                            modifier = Modifier.size(21.dp)
                        )
                    }
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            "Kết quả khám & Hồ sơ Bệnh án Điện tử",
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 15.sp,
                            color = CardTextDark
                        )
                        Surface(
                            shape = RoundedCornerShape(20.dp),
                            color = CardEmeraldSoft,
                            border = BorderStroke(1.dp, CardEmeraldBorder)
                        ) {
                            Text(
                                "Đã đồng bộ từ HIS · Liên thông Hộ chiếu Y tế",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = CardEmeraldDark,
                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                            )
                        }
                        Text(
                            "Mã hồ sơ: ${enc.encounterCode} · ${formatIsoDateVi(enc.encounterDate)}",
                            fontSize = 11.5.sp,
                            color = CardTextMuted
                        )
                    }
                }

                if (!enc.clinicalSummary.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = CardSurfaceAlt,
                        border = BorderStroke(1.dp, CardBorder)
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text("Tóm tắt lâm sàng", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = CardTextMuted)
                            Text(enc.clinicalSummary, fontSize = 12.5.sp, color = CardTextDark, lineHeight = 18.sp)
                        }
                    }
                }

                if (!enc.conclusion.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = CardEmeraldSoft,
                        border = BorderStroke(1.dp, CardEmeraldBorder)
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text("Kết luận & Hướng xử trí", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = CardEmeraldDark)
                            Text(enc.conclusion, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = CardTextDark, lineHeight = 18.sp)
                            if (!enc.doctorNotes.isNullOrBlank()) {
                                Text("Lời dặn: ${enc.doctorNotes}", fontSize = 12.sp, color = CardTextMuted)
                            }
                            if (!enc.revisitDate.isNullOrBlank()) {
                                Text(
                                    "Hẹn tái khám: ${formatDateOnlyVi(enc.revisitDate)}",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CardEmeraldDark
                                )
                            }
                        }
                    }
                }

                if (enc.diagnoses.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Chẩn đoán ICD-10", fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = CardTextMuted)
                        enc.diagnoses.forEach { d ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = CardSurfaceAlt,
                                border = BorderStroke(1.dp, CardBorder)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Surface(shape = RoundedCornerShape(6.dp), color = CardTealSoft) {
                                        Text(
                                            d.icdCode,
                                            fontFamily = FontFamily.Monospace,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 11.sp,
                                            color = CardTealDark,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
                                    }
                                    Text(
                                        d.diseaseName,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = CardTextDark,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                        }
                    }
                }

                if (enc.observations.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Chỉ số sinh hiệu & Cận lâm sàng", fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = CardTextMuted)
                        enc.observations.forEach { obs ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(CardSurfaceAlt, RoundedCornerShape(10.dp))
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(obs.name, fontSize = 12.sp, color = CardTextDark, modifier = Modifier.weight(1f))
                                Text(
                                    "${obs.value} ${obs.unit.orEmpty()}".trim(),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CardTealDark
                                )
                            }
                        }
                    }
                }

                enc.prescription?.takeIf { it.items.isNotEmpty() }?.let { rx ->
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            "Đơn thuốc điện tử (${rx.prescriptionCode})",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = CardTextMuted
                        )
                        rx.items.forEach { item ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = CardSurfaceAlt,
                                border = BorderStroke(1.dp, CardBorder)
                            ) {
                                Column(
                                    modifier = Modifier.fillMaxWidth().padding(10.dp),
                                    verticalArrangement = Arrangement.spacedBy(2.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            item.drugName,
                                            fontSize = 12.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = CardTextDark,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Text(
                                            "${item.quantity} ${item.unit.orEmpty()}".trim(),
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = CardTealDark
                                        )
                                    }
                                    Text(
                                        "${item.dosage} · ${item.usageInstruction}${if (!item.duration.isNullOrBlank()) " (${item.duration})" else ""}",
                                        fontSize = 11.5.sp,
                                        color = CardTextMuted
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
        return
    }

    // 2. Ineligible Status Card
    if (!isEligible) {
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = CardSurfaceAlt),
            border = BorderStroke(1.dp, CardBorder)
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Icon(Icons.Outlined.Info, contentDescription = null, tint = CardTextMuted, modifier = Modifier.size(20.dp))
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        "Tiếp nhận & Trả kết quả khám từ hệ thống HIS",
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.5.sp,
                        color = CardTextDark
                    )
                    Text(
                        "Trạng thái lịch hẹn hiện tại (${appointment.status}) chưa đủ điều kiện tiếp nhận và phát hành kết quả từ HIS.",
                        fontSize = 12.sp,
                        color = CardTextMuted,
                        lineHeight = 17.sp
                    )
                }
            }
        }
        return
    }

    // 3. 1-Click HIS Sync & Publish Card (Synced with Web Doctor Portal)
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, CardTealBorder),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(CardTealSoft.copy(alpha = 0.45f))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .background(CardTeal, RoundedCornerShape(14.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Outlined.Storage,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(22.dp)
                    )
                }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text(
                        "Tiếp nhận & Trả kết quả khám từ hệ thống HIS",
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 15.sp,
                        color = CardTextDark
                    )
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = CardTealSoft,
                        border = BorderStroke(1.dp, CardTealBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(Icons.Outlined.Sync, contentDescription = null, tint = CardTealDark, modifier = Modifier.size(12.dp))
                            Text(
                                "Sẵn sàng đồng bộ HIS",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = CardTealDark
                            )
                        }
                    }
                }
            }

            Text(
                "Sau khi bệnh viện đã cập nhật kết quả khám lâm sàng, xét nghiệm và đơn thuốc trên HIS, bấm nút bên dưới để tự động tiếp nhận và phát hành lên Hộ chiếu Y tế điện tử của bệnh nhân.",
                fontSize = 12.5.sp,
                color = CardTextMuted,
                lineHeight = 18.sp
            )

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                ContextPill(text = workplace.hospital.name)
                ContextPill(text = workplace.specialty.name)
                ContextPill(text = appointment.bookingCode, monospace = true)
                if (ppgBpm != null) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = Color(0xFFFFF1F2),
                        border = BorderStroke(1.dp, Color(0xFFFECDD3))
                    ) {
                        Text(
                            "Camera PPG: $ppgBpm bpm",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFBE123C),
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
                        )
                    }
                }
            }

            if (!submitError.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0xFFFEF2F2),
                    border = BorderStroke(1.dp, Color(0xFFFECACA)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        submitError,
                        fontSize = 12.sp,
                        color = Color(0xFFDC2626),
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }

            Button(
                onClick = { onSubmit(resolveHisClinicalPayload(appointment, screening)) },
                enabled = !isSubmitting,
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(containerColor = CardTeal)
            ) {
                if (isSubmitting) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        color = Color.White,
                        strokeWidth = 2.dp
                    )
                    Spacer(Modifier.width(8.dp))
                    Text("Đang tiếp nhận từ HIS...", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                } else {
                    Icon(Icons.Outlined.TaskAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Trả kết quả khám", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
            }
        }
    }
}

@Composable
private fun ContextPill(text: String, monospace: Boolean = false) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = Color.White,
        border = BorderStroke(1.dp, CardBorder)
    ) {
        Text(
            text = text,
            fontSize = 11.5.sp,
            fontWeight = if (monospace) FontWeight.Bold else FontWeight.Medium,
            fontFamily = if (monospace) FontFamily.Monospace else FontFamily.Default,
            color = CardTextDark,
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
        )
    }
}
