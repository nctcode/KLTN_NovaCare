'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HeartPulse,
  Image as ImageIcon,
  Info,
  Loader2,
  MapPin,
  MessageSquareQuote,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { findBodyRegionById } from '@/constants/bodyRegions';
import type {
  AppointmentScreening,
  AppointmentScreeningMedia,
} from '@/types/appointment.types';

interface DoctorAiScreeningSectionProps {
  hasPreExamSession: boolean;
  screening?: AppointmentScreening | null;
  isLoading: boolean;
}

export const AI_RISK_META: Record<
  string,
  { label: string; shortLabel: string; badgeClass: string; stripClass: string }
> = {
  EMERGENCY: {
    label: 'Khẩn cấp — Cần xử trí ngay',
    shortLabel: 'Khẩn cấp',
    badgeClass: 'border-rose-300 bg-rose-50 text-rose-800',
    stripClass: 'border-rose-200 bg-rose-50/70',
  },
  URGENT: {
    label: 'Ưu tiên — Cần khám sớm',
    shortLabel: 'Cần khám sớm',
    badgeClass: 'border-orange-300 bg-orange-50 text-orange-800',
    stripClass: 'border-orange-200 bg-orange-50/70',
  },
  CONSULT: {
    label: 'Khuyến nghị khám bác sĩ',
    shortLabel: 'Khuyến nghị khám',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-800',
    stripClass: 'border-amber-200 bg-amber-50/70',
  },
  MONITOR: {
    label: 'Theo dõi tại nhà',
    shortLabel: 'Theo dõi',
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    stripClass: 'border-emerald-200 bg-emerald-50/70',
  },
};

const LEGACY_REGION_LABELS: Record<string, string> = {
  eyes_nose: 'Mắt / Mũi / Tai',
  nape: 'Gáy / Cổ sau',
  abdomen_upper: 'Bụng trên',
  abdomen_lower: 'Bụng dưới',
  right_arm: 'Cánh tay phải',
  left_arm: 'Cánh tay trái',
  glutes: 'Vùng mông / Hông',
};

const CONFIDENCE_LABELS: Record<string, string> = {
  HIGH: 'Độ tin cậy cao',
  MEDIUM: 'Độ tin cậy trung bình',
  LOW: 'Mức tham khảo',
};

const SOURCE_LABELS: Record<string, string> = {
  RAG_LLM: 'Trợ lý AI y khoa (RAG + LLM)',
  QUESTIONNAIRE_RULES: 'Bộ quy tắc sàng lọc lâm sàng',
  RED_FLAG_RULES: 'Cảnh báo dấu hiệu nguy hiểm',
  IMAGE_ANALYSIS: 'Phân tích hình ảnh tổn thương',
};

function parseRecord(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof value === 'object' ? (value as Record<string, any>) : {};
}

function getString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function localizeRegion(id: string): string {
  const clean = id.trim();
  return (
    findBodyRegionById(clean)?.name ||
    LEGACY_REGION_LABELS[clean] ||
    clean.replaceAll('_', ' ')
  );
}

function localizeRegionsList(sources: unknown[]): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const src of sources) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      if (typeof item !== 'string' || !item.trim()) continue;
      const label = localizeRegion(item);
      if (!seen.has(label)) {
        seen.add(label);
        labels.push(label);
      }
    }
  }
  return labels;
}

function normalizeAnswer(value: unknown): {
  label: string;
  isPositive: boolean;
  isUnsure: boolean;
} {
  if (value === null || value === undefined || value === '') {
    return { label: 'Chưa trả lời', isPositive: false, isUnsure: false };
  }
  const raw = String(value).trim();
  const lower = raw.toLowerCase();
  if (lower === 'yes' || lower === 'true' || lower === 'có') {
    return { label: 'Có', isPositive: true, isUnsure: false };
  }
  if (lower === 'no' || lower === 'false' || lower === 'không') {
    return { label: 'Không', isPositive: false, isUnsure: false };
  }
  if (lower === 'unknown' || lower === 'unsure' || lower === 'không chắc') {
    return { label: 'Không chắc', isPositive: false, isUnsure: true };
  }
  if (lower === 'none' || lower === 'không có') {
    return { label: 'Không có', isPositive: false, isUnsure: false };
  }
  return { label: raw, isPositive: false, isUnsure: false };
}

function cleanEvidenceText(text: string): string {
  return text.replace(/\s*[—-]\s*(Có|Yes|True)\s*$/i, '').trim();
}

function getHeartRateStatus(bpm: number): {
  label: string;
  textClass: string;
} {
  if (bpm < 60) return { label: 'Nhịp chậm', textClass: 'text-amber-700' };
  if (bpm > 100) return { label: 'Nhịp nhanh', textClass: 'text-rose-700' };
  return { label: 'Trong ngưỡng bình thường', textClass: 'text-emerald-700' };
}

function ProtectedSymptomImage({
  media,
  index,
  onZoom,
}: {
  media: AppointmentScreeningMedia;
  index: number;
  onZoom: (url: string) => void;
}) {
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | undefined;
    let active = true;
    apiClient
      .getClient()
      .get(media.fileUrl, { responseType: 'blob' })
      .then((res) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setSrc(objectUrl);
      })
      .catch(() => active && setFailed(true));

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [media.fileUrl]);

  if (failed) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-400">
        <ImageIcon className="h-5 w-5" />
      </div>
    );
  }

  if (!src) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onZoom(src)}
      className="group relative aspect-square w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left focus:outline-none focus:ring-2 focus:ring-emerald-500"
      title="Bấm để phóng to ảnh tổn thương"
    >
      {/* Blob URL from authenticated API cannot use Next Image optimization */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`Ảnh tổn thương ${index + 1}`}
        className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
      />
      <span className="absolute bottom-1.5 right-1.5 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
        Ảnh {index + 1}
      </span>
    </button>
  );
}

export function DoctorAiScreeningSection({
  hasPreExamSession,
  screening,
  isLoading,
}: DoctorAiScreeningSectionProps) {
  const [zoomedSrc, setZoomedSrc] = useState<string | null>(null);

  const parsed = useMemo(() => {
    if (!screening) return null;

    const rec = parseRecord(screening.recommendations);
    const structured = parseRecord(screening.structuredData);
    const bodyDiagram = parseRecord(screening.bodyDiagramData);

    const rawRisk = String(
      screening.riskLevel || rec.riskLevel || 'CONSULT',
    ).toUpperCase();
    const riskMeta = AI_RISK_META[rawRisk] || {
      label: getString(rec.riskLabel) || rawRisk,
      shortLabel: rawRisk,
      badgeClass: 'border-amber-300 bg-amber-50 text-amber-800',
      stripClass: 'border-amber-200 bg-amber-50/70',
    };

    const specialtyName =
      getString(rec.recommendedSpecialtyName) ||
      getString(rec.recommendedSpecialty?.name) ||
      getString(rec.selectedSpecialty?.name);

    const rawConfidence = String(
      rec.selectedSpecialty?.confidence || '',
    ).toUpperCase();
    const confidenceLabel = CONFIDENCE_LABELS[rawConfidence];

    const ppgObj =
      (rec.ppg && typeof rec.ppg === 'object' ? rec.ppg : null) ||
      (structured.ppg && typeof structured.ppg === 'object'
        ? structured.ppg
        : null);
    const bpmRaw = ppgObj?.bpm;
    const bpm =
      typeof bpmRaw === 'number' && Number.isFinite(bpmRaw) && bpmRaw > 0
        ? Math.round(bpmRaw)
        : null;
    const rawPpgQuality = String(ppgObj?.quality || '').toUpperCase();
    const ppgQualityLabel =
      rawPpgQuality === 'GOOD'
        ? 'Chất lượng tín hiệu tốt'
        : rawPpgQuality
          ? 'Tín hiệu tham khảo'
          : undefined;

    const regions = localizeRegionsList([
      rec.regions,
      bodyDiagram.regions,
      structured.regions,
    ]);

    const summary =
      getString(rec.summary) ||
      getString(rec.riskLabel) ||
      getString(rec.vitalSignsAssessment);

    const redFlags: string[] = Array.isArray(rec.redFlags)
      ? rec.redFlags
          .map((item: any) =>
            typeof item === 'string' ? item.trim() : getString(item?.text),
          )
          .filter((x: unknown): x is string => Boolean(x))
      : [];

    const imageFindingsSet = new Set<string>();
    const imageFindings: string[] = [];
    if (Array.isArray(rec.imageAnalysisFindings)) {
      for (const f of rec.imageAnalysisFindings) {
        const s = getString(f);
        if (s && !imageFindingsSet.has(s)) {
          imageFindingsSet.add(s);
          imageFindings.push(s);
        }
      }
    }
    if (Array.isArray(rec.imageAssessments)) {
      for (const assess of rec.imageAssessments) {
        if (Array.isArray(assess?.observations)) {
          for (const obs of assess.observations) {
            const s = getString(obs);
            if (s && !imageFindingsSet.has(s)) {
              imageFindingsSet.add(s);
              imageFindings.push(s);
            }
          }
        }
      }
    }

    const positiveEvidence: string[] = [];
    if (Array.isArray(rec.evidence)) {
      for (const ev of rec.evidence) {
        if (
          ev &&
          typeof ev === 'object' &&
          String(ev.polarity || '').toUpperCase() === 'PRESENT'
        ) {
          const text = getString(ev.text);
          if (text) positiveEvidence.push(cleanEvidenceText(text));
        }
      }
    }

    const rawSource = String(
      rec.recommendationSource || screening.source || '',
    ).toUpperCase();
    const sourceLabel = SOURCE_LABELS[rawSource];
    const ppgExplanation = getString(rec.ppgExplanation);
    const limitations: string[] = Array.isArray(rec.limitations)
      ? rec.limitations.map(getString).filter((x): x is string => Boolean(x))
      : [];

    const questions = Array.isArray(screening.questions)
      ? screening.questions
      : [];
    const positiveQuestionCount = questions.filter(
      (q: any) => normalizeAnswer(q?.answer).isPositive,
    ).length;

    const symptomImages = Array.isArray(screening.media)
      ? screening.media.filter((m) => m.type === 'SYMPTOM_IMAGE')
      : [];

    return {
      riskMeta,
      specialtyName,
      confidenceLabel,
      bpm,
      ppgQualityLabel,
      regions,
      summary,
      redFlags,
      imageFindings,
      positiveEvidence,
      sourceLabel,
      ppgExplanation,
      limitations,
      questions,
      positiveQuestionCount,
      symptomImages,
    };
  }, [screening]);

  return (
    <section className="rounded-2xl border border-amber-200/80 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
            <BrainCircuit className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-black text-slate-900">
              Sàng lọc tiền khám AI
            </h2>
            <p className="mt-0.5 text-xs text-amber-800">
              Thông tin tham khảo trước khám, không thay thế đánh giá lâm sàng
              hoặc chẩn đoán của bác sĩ.
            </p>
          </div>
        </div>

        {screening?.completedAt && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Hoàn tất lúc{' '}
            {new Date(screening.completedAt).toLocaleString('vi-VN')}
          </span>
        )}
      </div>

      {!hasPreExamSession ? (
        <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
          Bệnh nhân chưa có phiếu sàng lọc tiền khám AI gắn với lịch hẹn này.
        </p>
      ) : isLoading ? (
        <div className="flex flex-col items-center justify-center py-10 text-xs text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-amber-700" />
          <span className="mt-2">Đang tải dữ liệu sàng lọc tiền khám...</span>
        </div>
      ) : !screening || !parsed ? (
        <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          Không thể tải phiếu sàng lọc tiền khám. Vui lòng thử tải lại trang.
        </p>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Top Clinical Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div
              className={`rounded-xl border p-3.5 ${parsed.riskMeta.stripClass}`}
            >
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                Mức độ ưu tiên
              </p>
              <div className="mt-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${parsed.riskMeta.badgeClass}`}
                >
                  {parsed.riskMeta.label}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <Stethoscope className="h-3.5 w-3.5 text-emerald-700" />
                Chuyên khoa AI gợi ý
              </p>
              <p className="mt-1.5 text-sm font-bold text-slate-900">
                {parsed.specialtyName || 'Chưa xác định chuyên khoa'}
              </p>
              {parsed.confidenceLabel && (
                <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                  {parsed.confidenceLabel}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <HeartPulse className="h-3.5 w-3.5 text-rose-600" />
                Nhịp tim Camera PPG
              </p>
              {parsed.bpm ? (
                <>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-lg font-black text-slate-900">
                      {parsed.bpm} bpm
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${getHeartRateStatus(parsed.bpm).textClass}`}
                    >
                      {getHeartRateStatus(parsed.bpm).label}
                    </span>
                  </div>
                  {parsed.ppgQualityLabel && (
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {parsed.ppgQualityLabel}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1.5 text-xs font-medium text-slate-500">
                  Chưa có dữ liệu đo PPG
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-teal-600" />
                Vùng cơ thể ghi nhận
              </p>
              {parsed.regions.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {parsed.regions.map((reg) => (
                    <span
                      key={reg}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800"
                    >
                      {reg}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-xs font-medium text-slate-500">
                  Chưa chọn vùng cụ thể
                </p>
              )}
            </div>
          </div>

          {/* 2-Column Structured Clinical Details */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left Column: AI Synthesis, Red Flags, Images & Positive Findings */}
            <div className="space-y-4 lg:col-span-7">
              {parsed.redFlags.length > 0 && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-rose-800">
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
                    Cảnh báo dấu hiệu cần lưu ý
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm text-rose-900">
                    {parsed.redFlags.map((flag, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                        <span>{flag}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/60 to-white p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  Tóm tắt nhận định AI
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-800">
                  {parsed.summary ||
                    'Hệ thống đã tiếp nhận thông tin khai báo ban đầu của bệnh nhân để bác sĩ tham khảo trước khi thăm khám.'}
                </p>
              </div>

              {(getString(screening.symptoms) ||
                getString(screening.voiceTranscript)) && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                  {getString(screening.symptoms) && (
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                        <FileText className="h-3.5 w-3.5 text-slate-500" />
                        Triệu chứng bệnh nhân mô tả
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                        {screening.symptoms}
                      </p>
                    </div>
                  )}
                  {getString(screening.voiceTranscript) && (
                    <div
                      className={
                        getString(screening.symptoms)
                          ? 'border-t border-slate-200/80 pt-3'
                          : ''
                      }
                    >
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                        <MessageSquareQuote className="h-3.5 w-3.5 text-slate-500" />
                        Lời kể bệnh nhân đã xác nhận
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm italic leading-relaxed text-slate-700">
                        &ldquo;{screening.voiceTranscript}&rdquo;
                      </p>
                    </div>
                  )}
                </div>
              )}

              {parsed.positiveEvidence.length > 0 && (
                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-900">
                    <Activity className="h-3.5 w-3.5 text-amber-700" />
                    Dấu hiệu dương tính được ghi nhận ({parsed.positiveEvidence.length})
                  </p>
                  <ul className="mt-2.5 space-y-2">
                    {parsed.positiveEvidence.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 rounded-xl border border-amber-100 bg-white px-3 py-2 text-xs font-medium leading-relaxed text-slate-800"
                      >
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(parsed.imageFindings.length > 0 ||
                parsed.symptomImages.length > 0) && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                    <Camera className="h-3.5 w-3.5 text-teal-600" />
                    Hình ảnh tổn thương & Nhận định AI Vision
                  </p>

                  {parsed.imageFindings.length > 0 && (
                    <ul className="mt-2.5 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                      {parsed.imageFindings.map((finding, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                          <span>{finding}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {parsed.symptomImages.length > 0 && (
                    <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                      {parsed.symptomImages.map((media, idx) => (
                        <ProtectedSymptomImage
                          key={media.id}
                          media={media}
                          index={idx}
                          onZoom={setZoomedSrc}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(parsed.sourceLabel ||
                parsed.ppgExplanation ||
                parsed.limitations.length > 0) && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs text-slate-500 space-y-1">
                  {parsed.sourceLabel && (
                    <p className="flex items-center gap-1.5 font-medium text-slate-600">
                      <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        Nguồn phân tích: <strong className="text-slate-700">{parsed.sourceLabel}</strong>
                      </span>
                    </p>
                  )}
                  {parsed.ppgExplanation && (
                    <p className="pl-5 leading-relaxed">{parsed.ppgExplanation}</p>
                  )}
                  {parsed.limitations.map((lim, idx) => (
                    <p key={idx} className="pl-5 leading-relaxed">
                      {lim}
                    </p>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Screening Questionnaire */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <ClipboardCheck className="h-3.5 w-3.5 text-teal-600" />
                  Bộ câu hỏi sàng lọc ({parsed.questions.length})
                </p>
                {parsed.questions.length > 0 && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      parsed.positiveQuestionCount > 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {parsed.positiveQuestionCount} dấu hiệu Có /{' '}
                    {parsed.questions.length} câu
                  </span>
                )}
              </div>

              {parsed.questions.length > 0 ? (
                <div className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
                  {parsed.questions.map((item: any, index: number) => {
                    const ans = normalizeAnswer(item?.answer);
                    return (
                      <div
                        key={item?.id || index}
                        className={`rounded-xl border p-3 transition ${
                          ans.isPositive
                            ? 'border-amber-300 bg-amber-50/70'
                            : 'border-slate-200/80 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-xs font-semibold leading-relaxed text-slate-800">
                            <span className="mr-1 font-bold text-slate-500">
                              {index + 1}.
                            </span>
                            {item?.question || item?.questionText}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              ans.isPositive
                                ? 'bg-amber-600 text-white'
                                : ans.isUnsure
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {ans.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  Không có dữ liệu câu hỏi sàng lọc.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Zoom Modal for Symptom Image */}
      {zoomedSrc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomedSrc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomedSrc(null)}
              className="absolute right-3 top-3 rounded-full bg-slate-900/80 p-1.5 text-white hover:bg-slate-800"
              aria-label="Đóng ảnh"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomedSrc}
              alt="Ảnh tổn thương phóng to"
              className="max-h-[88vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
