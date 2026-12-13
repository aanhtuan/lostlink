export type VerificationHint = {
  label: string;
  template: string;
};

/** Category-specific prompts that help claimants write clear evidence and owners verify safely. */
export const VERIFICATION_HINTS: Record<string, VerificationHint[]> = {
  electronics: [
    { label: "Tên thiết bị / Bluetooth", template: "Tên thiết bị hiển thị: " },
    { label: "Ốp bảo vệ / vết trầy", template: "Đặc điểm vỏ/ốp hoặc vết trầy: " },
    { label: "4 số cuối Serial / IMEI", template: "4 ký tự cuối Serial/IMEI: " },
    { label: "Hình nền / phụ kiện kèm", template: "Hình nền hoặc phụ kiện đi kèm: " },
  ],
  documents: [
    { label: "4 số cuối mã thẻ / CCCD", template: "4 số cuối trên giấy tờ: " },
    { label: "Ngày sinh / quê quán", template: "Ngày sinh / thông tin in trên thẻ: " },
    { label: "Đơn vị cấp / lớp / khoa", template: "Trường / đơn vị cấp: " },
  ],
  keys: [
    { label: "Số lượng chìa trên chùm", template: "Số lượng chìa khóa: " },
    { label: "Hãng xe / móc khóa riêng", template: "Hãng xe và đặc điểm móc khóa: " },
    { label: "Thẻ từ / ký hiệu khắc", template: "Thẻ từ hoặc ký hiệu đặc biệt: " },
  ],
  bags: [
    { label: "Các loại thẻ / đồ bên trong", template: "Đồ vật hoặc thẻ bên trong: " },
    { label: "Ngăn phụ / vật nhỏ kèm theo", template: "Vật nhỏ trong ngăn phụ: " },
    { label: "Nhãn hiệu / dấu mòn riêng", template: "Nhãn hiệu hoặc vết mòn/trầy: " },
  ],
  pets: [
    { label: "Tên gọi phản hồi", template: "Tên bé hay phản hồi khi gọi: " },
    { label: "Đặc điểm lông / vòng cổ", template: "Dấu lông riêng hoặc vòng cổ: " },
    { label: "Thói quen / sổ tiêm ngừa", template: "Thói quen riêng hoặc ảnh chụp trước đó: " },
  ],
  other: [
    { label: "Dấu hiệu sử dụng riêng", template: "Vết trầy / dấu hiệu riêng: " },
    { label: "Phụ kiện / hộp đi kèm", template: "Phụ kiện hoặc đồ đi kèm: " },
    { label: "Chi tiết chỉ chủ đồ biết", template: "Chi tiết nhận dạng riêng: " },
  ],
};

export function verificationHints(category?: string): VerificationHint[] {
  return VERIFICATION_HINTS[category || "other"] || VERIFICATION_HINTS.other;
}

/** Detect potentially sensitive personal identifiers in public report text. */
export function detectSensitiveText(text: string): string[] {
  const warnings: string[] = [];
  const compact = text.replace(/[\s.-]+/g, "");
  if (/(?:\+?84|0)(?:3|5|7|8|9)\d{8}\b/.test(compact)) {
    warnings.push("số điện thoại");
  }
  if (/\b\d{12}\b/.test(compact) || /\b\d{13,19}\b/.test(compact)) {
    warnings.push("dãy số giống CCCD / số thẻ ngân hàng");
  }
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text)) {
    warnings.push("địa chỉ email");
  }
  return warnings;
}
