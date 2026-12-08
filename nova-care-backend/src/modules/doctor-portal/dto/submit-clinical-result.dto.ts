import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ObservationCategory } from '@prisma/client';

export class SubmitDiagnosisDto {
  @IsString()
  @MinLength(1, { message: 'Mã ICD-10 không được để trống' })
  icdCode!: string;

  @IsString()
  @MinLength(1, { message: 'Tên chẩn đoán bệnh không được để trống' })
  diseaseName!: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @IsOptional()
  @IsString()
  note?: string;
}

export class SubmitObservationDto {
  @IsOptional()
  @IsEnum(ObservationCategory)
  category?: ObservationCategory;

  @IsString()
  @MinLength(1, { message: 'Tên chỉ số sinh hiệu / xét nghiệm không được để trống' })
  name!: string;

  @IsString()
  @MinLength(1, { message: 'Giá trị chỉ số không được để trống' })
  value!: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  referenceRange?: string;

  @IsOptional()
  @IsString()
  interpretation?: string;
}

export class SubmitPrescriptionItemDto {
  @IsString()
  @MinLength(1, { message: 'Tên thuốc không được để trống' })
  drugName!: string;

  @IsString()
  @MinLength(1, { message: 'Liều dùng không được để trống' })
  dosage!: string;

  @IsString()
  @MinLength(1, { message: 'Cách dùng không được để trống' })
  usageInstruction!: string;

  @Type(() => Number)
  @IsInt({ message: 'Số lượng thuốc phải là số nguyên' })
  @Min(1, { message: 'Số lượng thuốc tối thiểu là 1' })
  quantity!: number;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  duration?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class SubmitClinicalResultDto {
  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  @IsString()
  @MinLength(3, { message: 'Tóm tắt lâm sàng tối thiểu 3 ký tự' })
  clinicalSummary!: string;

  @IsOptional()
  @IsString()
  physicalExamination?: string;

  @IsOptional()
  @IsString()
  initialDiagnosis?: string;

  @IsOptional()
  @IsString()
  treatmentPlan?: string;

  @IsString()
  @MinLength(3, { message: 'Kết luận khám bệnh tối thiểu 3 ký tự' })
  conclusion!: string;

  @IsOptional()
  @IsString()
  doctorNotes?: string;

  @IsOptional()
  @IsISO8601({}, { message: 'Ngày tái khám phải đúng định dạng ISO-8601' })
  revisitDate?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Vui lòng nhập ít nhất 1 chẩn đoán ICD-10' })
  @ValidateNested({ each: true })
  @Type(() => SubmitDiagnosisDto)
  diagnoses!: SubmitDiagnosisDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitObservationDto)
  observations?: SubmitObservationDto[];

  @IsOptional()
  @IsString()
  prescriptionNote?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitPrescriptionItemDto)
  prescriptionItems?: SubmitPrescriptionItemDto[];
}
