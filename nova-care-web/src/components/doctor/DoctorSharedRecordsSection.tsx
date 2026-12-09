'use client';

import { useState } from 'react';
import {
  Activity,
  Building2,
  Calendar,
  ChevronRight,
  ClipboardList,
  FileHeart,
  Loader2,
  Pill,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { DoctorSharedRecordView } from '@/types/doctor-portal.types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface DoctorSharedRecordsSectionProps {
  records?: DoctorSharedRecordView[];
  isLoading?: boolean;
}

function formatRecordDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

export function DoctorSharedRecordsSection({
  records = [],
  isLoading = false,
}: DoctorSharedRecordsSectionProps) {
  const [selectedRecord, setSelectedRecord] = useState<DoctorSharedRecordView | null>(null);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
            <FileHeart className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900">Hồ sơ khám trước được chia sẻ</h2>
            <p className="text-xs text-slate-500">
              Dữ liệu bệnh án từ các lần khám trước do bệnh nhân cấp quyền truy cập cho cơ sở
            </p>
          </div>
        </div>

        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
          {records.length} bệnh án
        </span>
      </div>

      {isLoading ? (
        <div className="mt-5 flex items-center gap-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
          Đang tải hồ sơ được chia sẻ...
        </div>
      ) : records.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-500">
          Bệnh nhân chưa chia sẻ hồ sơ khám trước cho cơ sở này.
        </div>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {records.map((record) => {
            const primaryDiagnosis = record.diagnoses?.[0]
              ? `${record.diagnoses[0].diseaseName} (${record.diagnoses[0].icdCode})`
              : record.initialDiagnosis || record.conclusion || 'Chưa chia sẻ tóm tắt chẩn đoán';
            const rxCount = record.prescription?.items?.length || 0;

            return (
              <div
                key={record.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/40 p-4 transition hover:border-emerald-300 hover:bg-white"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatRecordDate(record.encounterDate)}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                      {record.specialtyName}
                    </span>
                  </div>

                  <div>
                    <h3 className="flex items-center gap-1.5 font-black text-slate-900 text-sm">
                      <Building2 className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span className="truncate">{record.hospitalName}</span>
                    </h3>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{record.doctorName}</span>
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                    <p className="text-[11px] font-bold uppercase text-slate-400">Chẩn đoán chính</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-800 line-clamp-2">
                      {primaryDiagnosis}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-600">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5">
                      {record.diagnoses?.length || 0} chẩn đoán
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5">
                      {record.observations?.length || 0} chỉ số
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5">
                      {rxCount} thuốc
                    </span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedRecord(record)}
                    className="h-8 rounded-xl border-emerald-300 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    Xem chi tiết
                    <ChevronRight className="ml-1 h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal chi tiết bệnh án được chia sẻ */}
      <Dialog open={!!selectedRecord} onOpenChange={(open) => !open && setSelectedRecord(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto bg-white rounded-3xl p-6 border border-slate-200 shadow-2xl space-y-5">
          {selectedRecord && (
            <>
              <DialogHeader className="space-y-1 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                    {selectedRecord.specialtyName}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {formatRecordDate(selectedRecord.encounterDate)}
                  </span>
                </div>
                <DialogTitle className="text-xl font-black text-slate-900">
                  {selectedRecord.hospitalName}
                </DialogTitle>
                <p className="text-xs font-semibold text-slate-600">
                  Bác sĩ điều trị: <strong className="text-slate-900">{selectedRecord.doctorName}</strong>
                </p>
              </DialogHeader>

              {/* Tóm tắt lâm sàng */}
              {(selectedRecord.chiefComplaint ||
                selectedRecord.clinicalSummary ||
                selectedRecord.treatmentPlan ||
                selectedRecord.conclusion) && (
                <div className="space-y-2.5">
                  <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <ClipboardList className="h-4 w-4 text-emerald-700" />
                    Tóm tắt lâm sàng
                  </h4>
                  <div className="grid gap-2.5 rounded-2xl bg-slate-50 p-4 text-sm">
                    {selectedRecord.chiefComplaint && (
                      <div>
                        <span className="text-xs font-bold text-slate-400 block">Lý do khám</span>
                        <p className="font-semibold text-slate-800 whitespace-pre-wrap">
                          {selectedRecord.chiefComplaint}
                        </p>
                      </div>
                    )}
                    {selectedRecord.clinicalSummary && (
                      <div>
                        <span className="text-xs font-bold text-slate-400 block">Diễn biến & Lâm sàng</span>
                        <p className="font-semibold text-slate-800 whitespace-pre-wrap">
                          {selectedRecord.clinicalSummary}
                        </p>
                      </div>
                    )}
                    {selectedRecord.treatmentPlan && (
                      <div>
                        <span className="text-xs font-bold text-slate-400 block">Hướng điều trị</span>
                        <p className="font-semibold text-slate-800 whitespace-pre-wrap">
                          {selectedRecord.treatmentPlan}
                        </p>
                      </div>
                    )}
                    {selectedRecord.conclusion && (
                      <div>
                        <span className="text-xs font-bold text-slate-400 block">Kết luận</span>
                        <p className="font-semibold text-slate-800 whitespace-pre-wrap">
                          {selectedRecord.conclusion}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Chẩn đoán */}
              {(selectedRecord.initialDiagnosis || selectedRecord.diagnoses?.length > 0) && (
                <div className="space-y-2.5">
                  <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <Stethoscope className="h-4 w-4 text-emerald-700" />
                    Chẩn đoán
                  </h4>
                  <div className="space-y-2 rounded-2xl border border-slate-200 p-4 text-sm">
                    {selectedRecord.initialDiagnosis && (
                      <p className="font-semibold text-slate-800">
                        Chẩn đoán ban đầu: {selectedRecord.initialDiagnosis}
                      </p>
                    )}
                    {selectedRecord.diagnoses?.length > 0 && (
                      <ul className="space-y-1.5">
                        {selectedRecord.diagnoses.map((d, idx) => (
                          <li key={idx} className="flex items-center gap-2 font-semibold text-slate-800">
                            <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800">
                              {d.icdCode}
                            </span>
                            <span>{d.diseaseName}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Chỉ số & Cận lâm sàng */}
              {selectedRecord.observations?.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <Activity className="h-4 w-4 text-emerald-700" />
                    Chỉ số & Kết quả cận lâm sàng
                  </h4>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {selectedRecord.observations.map((obs, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm"
                      >
                        <span className="text-xs font-bold text-slate-500 block">{obs.name}</span>
                        <span className="font-black text-slate-900">
                          {obs.value} {obs.unit || ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Đơn thuốc */}
              {selectedRecord.prescription && selectedRecord.prescription.items?.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <Pill className="h-4 w-4 text-emerald-700" />
                    Đơn thuốc đã kê
                  </h4>
                  <div className="space-y-2 rounded-2xl border border-slate-200 p-4 text-sm">
                    {selectedRecord.prescription.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col gap-0.5 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0"
                      >
                        <span className="font-bold text-slate-900">
                          {idx + 1}. {item.drugName} ({item.dosage})
                        </span>
                        <span className="text-xs text-slate-600">
                          {item.usageInstruction}
                          {item.duration ? ` · Thời gian: ${item.duration}` : ''}
                        </span>
                      </div>
                    ))}
                    {selectedRecord.prescription.note && (
                      <p className="pt-1 text-xs font-medium text-slate-500">
                        Lời dặn: {selectedRecord.prescription.note}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
