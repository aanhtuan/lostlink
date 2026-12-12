import { Platform } from "react-native";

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

/**
 * Redact a horizontal band on an image directly in the browser canvas before upload.
 * Produces a flattened JPEG data URI so the blurred pixels cannot be reversed.
 */
export async function blurPhotoBandOnWeb(
  uri: string,
  band: "top" | "center" | "bottom" = "center",
): Promise<string> {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    return uri;
  }
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(uri);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);

      const bandH = Math.max(24, Math.round(h * 0.28));
      const y =
        band === "top"
          ? Math.round(h * 0.08)
          : band === "bottom"
            ? Math.round(h * 0.64)
            : Math.round((h - bandH) / 2);
      const x = Math.round(w * 0.06);
      const bw = Math.round(w * 0.88);

      // Strong pixelation + blur pass so sensitive numbers are irreversibly obscured.
      const small = document.createElement("canvas");
      small.width = Math.max(8, Math.round(bw / 18));
      small.height = Math.max(6, Math.round(bandH / 18));
      const sctx = small.getContext("2d");
      if (sctx) {
        sctx.drawImage(canvas, x, y, bw, bandH, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(small, 0, 0, small.width, small.height, x, y, bw, bandH);
        ctx.imageSmoothingEnabled = true;
      }
      ctx.fillStyle = "rgba(15, 29, 48, 0.22)";
      ctx.fillRect(x, y, bw, bandH);

      resolve(canvas.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => reject(new Error("Không thể xử lý làm mờ ảnh này."));
    img.src = uri;
  });
}
