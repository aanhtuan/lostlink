import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";

export type Locale = "vi" | "en";

const STORAGE_KEY = "lostlink.locale.v1";

const categoriesVi: Record<string, string> = {
  electronics: "Điện tử",
  documents: "Giấy tờ",
  keys: "Chìa khóa",
  bags: "Túi / ví",
  pets: "Thú cưng",
  other: "Khác",
};

const categoriesEn: Record<string, string> = {
  electronics: "Electronics",
  documents: "Documents",
  keys: "Keys",
  bags: "Bags & Wallets",
  pets: "Pets",
  other: "Other",
};

const statesVi: Record<string, string> = {
  open: "Đang tìm",
  archived: "Đã lưu trữ",
  returned: "Đã giao trả",
  return_unverified: "Tin đã đóng",
  handover_pending: "Đang xem xét bàn giao",
  handover_confirmed: "Đã xác minh bàn giao",
  handover_unverified: "Chưa xác minh được bàn giao",
  pending: "Chờ duyệt",
  approved: "Đã chấp thuận",
  rejected: "Đã từ chối",
  withdrawn: "Đã rút",
  disputed: "Có tranh chấp",
  completed: "Hoàn tất",
  proposed: "Chờ đồng ý",
  accepted: "Đã đồng ý",
  cancelled: "Đã hủy",
  ready: "Đã có gợi ý",
  failed: "AI tạm lỗi",
  disabled: "Đã dừng",
};

const statesEn: Record<string, string> = {
  open: "Open",
  archived: "Archived",
  returned: "Returned",
  return_unverified: "Post closed",
  handover_pending: "Handover under review",
  handover_confirmed: "Handover verified",
  handover_unverified: "Handover could not be verified",
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  disputed: "Disputed",
  completed: "Completed",
  proposed: "Proposed",
  accepted: "Accepted",
  cancelled: "Cancelled",
  ready: "Suggestions ready",
  failed: "AI unavailable",
  disabled: "Disabled",
};

const reasonEnMap: Record<string, string> = {
  "Tin đối ứng": "Opposite match",
  "Cùng khu vực": "Same area",
  "Cùng loại đồ vật": "Same category",
  "Gợi ý ngữ nghĩa": "Semantic match",
  "Khớp đặc điểm mô tả": "Matches description",
  "Tương đồng ngữ nghĩa AI": "AI semantic match",
};

const noticeEnMap: Record<string, string> = {
  "Kết quả từ khóa và bộ lọc": "Keyword & filter results",
  "Gợi ý AI kết hợp ngữ nghĩa & đặc điểm thị giác":
    "AI semantic & visual match suggestions",
};

function readInitialWebLocale(): Locale {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "vi" || saved === "en") return saved;
    } catch {
      // Ignore storage errors.
    }
  }
  return "vi";
}

type I18nContextValue = {
  locale: Locale;
  isEn: boolean;
  dateLocale: string;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  tr: (vi: string, en: string) => string;
  categoryLabel: (key: string) => string;
  categoryOptions: Record<string, string>;
  stateLabel: (key: string) => string;
  reasonLabel: (reason: string) => string;
  noticeLabel: (notice: string) => string;
};

const I18nContext = createContext<I18nContextValue>({
  locale: "vi",
  isEn: false,
  dateLocale: "vi-VN",
  setLocale: () => {},
  toggleLocale: () => {},
  tr: (vi) => vi,
  categoryLabel: (k) => categoriesVi[k] || k,
  categoryOptions: categoriesVi,
  stateLabel: (k) => statesVi[k] || k,
  reasonLabel: (r) => r,
  noticeLabel: (n) => n,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readInitialWebLocale);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (active && (saved === "vi" || saved === "en")) {
          setLocaleState(saved);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors.
      }
    } else {
      AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "vi" ? "en" : "vi");
  }, [locale, setLocale]);

  const value = useMemo<I18nContextValue>(() => {
    const isEn = locale === "en";
    const cats = isEn ? categoriesEn : categoriesVi;
    const sts = isEn ? statesEn : statesVi;
    return {
      locale,
      isEn,
      dateLocale: isEn ? "en-GB" : "vi-VN",
      setLocale,
      toggleLocale,
      tr: (vi: string, en: string) => (isEn ? en : vi),
      categoryLabel: (key: string) =>
        cats[key] || (isEn ? "Item" : "Đồ vật"),
      categoryOptions: cats,
      stateLabel: (key: string) => sts[key] || key,
      reasonLabel: (reason: string) =>
        isEn ? reasonEnMap[reason] || reason : reason,
      noticeLabel: (notice: string) =>
        isEn ? noticeEnMap[notice] || notice : notice,
    };
  }, [locale, setLocale, toggleLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
