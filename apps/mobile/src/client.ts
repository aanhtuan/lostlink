import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import { mockApi, mockRpc, mockSupabase } from "./mock";

export const isMockMode = process.env.EXPO_PUBLIC_MOCK_MODE === "true";

export const configured =
  isMockMode ||
  Boolean(
    process.env.EXPO_PUBLIC_SUPABASE_URL &&
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  );
export const apiUrl =
  process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:8008";
const safeStorage = {
  getItem: (k: string) =>
    typeof window === "undefined"
      ? Promise.resolve(null)
      : AsyncStorage.getItem(k),
  setItem: (k: string, v: string) =>
    typeof window === "undefined"
      ? Promise.resolve()
      : AsyncStorage.setItem(k, v),
  removeItem: (k: string) =>
    typeof window === "undefined"
      ? Promise.resolve()
      : AsyncStorage.removeItem(k),
};
const realSupabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL || "http://127.0.0.1:56321",
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "local-configuration-required",
  {
    auth: {
      storage: Platform.OS === "web" ? safeStorage : AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  },
);
export const supabase: typeof realSupabase = isMockMode
  ? mockSupabase
  : realSupabase;
export async function rpc<T = unknown>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (isMockMode) return mockRpc<T>(name, args);
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export async function api(path: string, options: RequestInit = {}) {
  if (isMockMode) return mockApi(path, options);
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Vui lòng đăng nhập");
  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${session.access_token}`,
      },
    });
  } catch {
    throw new Error("Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      typeof body.detail === "string"
        ? body.detail
        : "Thao tác thất bại. Vui lòng thử lại.",
    );
  }
  return response;
}
export const categories: Record<string, string> = {
  electronics: "Điện tử",
  documents: "Giấy tờ",
  keys: "Chìa khóa",
  bags: "Túi / ví",
  pets: "Thú cưng",
  other: "Khác",
};
export const states: Record<string, string> = {
  open: "Đang tìm",
  archived: "Đã lưu trữ",
  returned: "Đã giao trả",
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
export type Report = {
  id: string;
  owner_id: string;
  kind: "LOST" | "FOUND";
  title: string;
  description: string;
  category: string;
  area: string;
  occurred_at: string;
  status: string;
  hidden: boolean;
  ai_status: string;
  revision: number;
  reasons?: string[];
  return_unverified?: boolean;
  self_recovered_at?: string | null;
};
export type MyReportActivity = {
  report_id: string;
  pending_count: number;
  next_claim_id: string | null;
  next_claim_status: string | null;
  awaiting_peer: boolean;
  suggestion_count: number;
};
export type Claim = {
  id: string;
  report_id: string;
  claimant_id: string;
  lost_report_id: string | null;
  status: string;
  handover_review_state?: "pending" | "confirmed" | "unverified" | null;
};
export const claimStatusKey = (claim: Claim) =>
  claim.handover_review_state
    ? `handover_${claim.handover_review_state}`
    : claim.status;

export const reportStatusKey = (status: string, returnUnverified?: boolean) =>
  status === "returned" && returnUnverified ? "return_unverified" : status;

export type Media = {
  id: string;
  report_id: string | null;
  claim_id: string | null;
  owner_id: string;
};
export function unwrap<T>(result: {
  data: T | null;
  error: { message: string } | null;
}): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}
