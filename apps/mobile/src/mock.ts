import type { Session } from "@supabase/supabase-js";

type AnyRow = Record<string, any>;

const USER_MINH = {
  id: "546366d0-8fcc-4035-85c1-3516d35b5ab1",
  email: "minh.nguyen@lostlink.local",
  display_name: "Minh Nguyễn",
};

const USER_AN = {
  id: "f739a3ec-e522-4e97-a418-d308ff68e663",
  email: "an.tran@lostlink.local",
  display_name: "An Trần",
};

const USER_LINH = {
  id: "06514012-6a94-4259-9465-99ed4eebba45",
  email: "linh.le@lostlink.local",
  display_name: "Linh Lê",
};

function makeSession(user = USER_MINH): Session {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: "mock-access-token",
    refresh_token: "mock-refresh-token",
    expires_in: 3600,
    expires_at: now + 3600,
    token_type: "bearer",
    user: {
      id: user.id,
      aud: "authenticated",
      role: "authenticated",
      email: user.email,
      email_confirmed_at: new Date(Date.now() - 86400_000 * 10).toISOString(),
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: { display_name: user.display_name },
      identities: [],
      created_at: new Date(Date.now() - 86400_000 * 30).toISOString(),
      updated_at: new Date().toISOString(),
    },
  };
}

/** Sleek matte studio technical vector cards (16:10, 800x500) for mock media items. */
function makeGeometricSvg(opts: {
  bg1: string;
  bg2: string;
  accent: string;
  badge: string;
  glyph: "earbuds" | "wallet" | "idcard" | "key" | "tablet" | "watch";
}): string {
  const shapes: Record<typeof opts.glyph, string> = {
    earbuds: `
      <rect x="270" y="135" width="260" height="220" rx="44" fill="#1e1e22" stroke="#e4e4e7" stroke-width="5"/>
      <line x1="273" y1="225" x2="527" y2="225" stroke="#323238" stroke-width="4"/>
      <rect x="372" y="216" width="56" height="18" rx="5" fill="#2b2b31" stroke="#52525b" stroke-width="2"/>
      <circle cx="400" cy="292" r="6" fill="${opts.accent}"/>
    `,
    wallet: `
      <rect x="235" y="150" width="330" height="205" rx="18" fill="#1e1b18" stroke="${opts.accent}" stroke-width="5"/>
      <rect x="258" y="128" width="250" height="36" rx="8" fill="#2a2621" stroke="#57534e" stroke-width="3"/>
      <rect x="448" y="224" width="128" height="58" rx="10" fill="#151413" stroke="#a8a29e" stroke-width="3.5"/>
      <circle cx="480" cy="253" r="8" fill="${opts.accent}"/>
    `,
    idcard: `
      <rect x="220" y="140" width="360" height="220" rx="16" fill="#1c1c20" stroke="#d4d4d8" stroke-width="4.5"/>
      <line x1="222" y1="192" x2="578" y2="192" stroke="#2e2e34" stroke-width="4"/>
      <rect x="252" y="218" width="84" height="104" rx="8" fill="#27272c" stroke="#3f3f46" stroke-width="2.5"/>
      <rect x="364" y="226" width="172" height="14" rx="4" fill="#e4e4e7" opacity="0.85"/>
      <rect x="364" y="258" width="128" height="11" rx="3" fill="${opts.accent}" opacity="0.75"/>
      <rect x="364" y="286" width="148" height="11" rx="3" fill="#71717a" opacity="0.55"/>
    `,
    key: `
      <circle cx="322" cy="250" r="66" fill="none" stroke="#e4e4e7" stroke-width="14"/>
      <circle cx="322" cy="250" r="24" fill="#161618" stroke="${opts.accent}" stroke-width="4"/>
      <rect x="388" y="240" width="178" height="20" rx="5" fill="#e4e4e7"/>
      <rect x="492" y="260" width="20" height="36" rx="4" fill="${opts.accent}"/>
      <rect x="532" y="260" width="20" height="48" rx="4" fill="#e4e4e7"/>
    `,
    tablet: `
      <rect x="255" y="105" width="290" height="290" rx="18" fill="#141416" stroke="#d4d4d8" stroke-width="5"/>
      <rect x="275" y="125" width="250" height="250" rx="8" fill="#1d1d22"/>
      <line x1="235" y1="355" x2="555" y2="145" stroke="${opts.accent}" stroke-width="7" stroke-linecap="square"/>
    `,
    watch: `
      <rect x="364" y="95" width="72" height="310" rx="10" fill="#1c1c20" stroke="#3f3f46" stroke-width="3"/>
      <circle cx="400" cy="250" r="88" fill="#141416" stroke="#e4e4e7" stroke-width="7"/>
      <line x1="400" y1="250" x2="400" y2="192" stroke="#f4f4f5" stroke-width="6" stroke-linecap="square"/>
      <line x1="400" y1="250" x2="444" y2="272" stroke="${opts.accent}" stroke-width="5" stroke-linecap="square"/>
      <circle cx="400" cy="250" r="6" fill="${opts.accent}"/>
    `,
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
    <defs>
      <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="#ffffff" opacity="0.07"/>
      </pattern>
    </defs>
    <rect width="800" height="500" fill="#161618"/>
    <rect width="800" height="500" fill="url(#grid)"/>
    ${shapes[opts.glyph]}
    <rect x="28" y="434" width="128" height="34" rx="5" fill="#1f1f23" stroke="#2e2e34" stroke-width="1.5"/>
    <text x="92" y="456" text-anchor="middle" fill="#a1a1aa" font-family="monospace" font-size="13" font-weight="600">${opts.badge.toUpperCase()}</text>
  </svg>`;
}

const hoursAgo = (h: number) =>
  new Date(Date.now() - h * 3600_000).toISOString();

const mediaBlobs = new Map<string, Blob>();

function seedMedia(id: string, svg: string) {
  mediaBlobs.set(id, new Blob([svg], { type: "image/svg+xml" }));
}

seedMedia(
  "media-airpods-1",
  makeGeometricSvg({
    bg1: "#eef4fb",
    bg2: "#dbe8f8",
    accent: "#65c48c",
    badge: "AirPods Pro",
    glyph: "earbuds",
  }),
);
seedMedia(
  "media-wallet-2",
  makeGeometricSvg({
    bg1: "#fdf6ec",
    bg2: "#f7e6cc",
    accent: "#e2b34c",
    badge: "Vi da nau",
    glyph: "wallet",
  }),
);
seedMedia(
  "media-idcard-3",
  makeGeometricSvg({
    bg1: "#edf3fa",
    bg2: "#d6e4f5",
    accent: "#65c48c",
    badge: "Giay to",
    glyph: "idcard",
  }),
);
seedMedia(
  "media-keys-4",
  makeGeometricSvg({
    bg1: "#fef8ec",
    bg2: "#f5e6c8",
    accent: "#e2b34c",
    badge: "Smartkey",
    glyph: "key",
  }),
);
seedMedia(
  "media-ipad-6",
  makeGeometricSvg({
    bg1: "#eef5ff",
    bg2: "#d4e5fc",
    accent: "#e2b34c",
    badge: "iPad Air",
    glyph: "tablet",
  }),
);
seedMedia(
  "media-watch-8",
  makeGeometricSvg({
    bg1: "#f3f6fa",
    bg2: "#e1e8f2",
    accent: "#a1a1aa",
    badge: "Dong ho co",
    glyph: "watch",
  }),
);

const db: Record<string, AnyRow[]> = {
  admins: [{ user_id: USER_MINH.id }],
  profiles: [
    {
      id: USER_MINH.id,
      display_name: USER_MINH.display_name,
      suspended: false,
    },
    { id: USER_AN.id, display_name: USER_AN.display_name, suspended: false },
    {
      id: USER_LINH.id,
      display_name: USER_LINH.display_name,
      suspended: false,
    },
  ],
  reports: [
    {
      id: "rep-airpods-01",
      owner_id: USER_MINH.id,
      kind: "FOUND",
      title: "Tai nghe AirPods Pro 2 hộp sạc trắng có ốp silicon xanh navy",
      description:
        "Nhặt được tại bàn đọc tầng 2 Thư viện Khoa học Tổng hợp. Hộp sạc còn khoảng nửa pin, bên ngoài bọc ốp silicon màu xanh đậm, không dán sticker bên ngoài.",
      category: "electronics",
      area: "Quận 1, TP.HCM",
      occurred_at: hoursAgo(3),
      created_at: hoursAgo(2.5),
      status: "open",
      hidden: false,
      ai_status: "ready",
      revision: 1,
    },
    {
      id: "rep-wallet-02",
      owner_id: USER_AN.id,
      kind: "LOST",
      title: "Ví da bò màu nâu sẫm gấp đôi kèm thẻ sinh viên",
      description:
        "Đánh rơi trên tuyến buýt hoặc khu vực nhà văn hóa Sinh viên ĐHQG. Ví da trơn màu nâu cà phê, đường chỉ may màu kem, bên trong có một số giấy tờ tùy thân.",
      category: "bags",
      area: "TP. Thủ Đức, TP.HCM",
      occurred_at: hoursAgo(7),
      created_at: hoursAgo(6),
      status: "open",
      hidden: false,
      ai_status: "ready",
      revision: 1,
    },
    {
      id: "rep-docs-03",
      owner_id: USER_LINH.id,
      kind: "FOUND",
      title: "Thẻ căn cước và giấy phép lái xe hạng A1 trong bìa nhựa trong",
      description:
        "Nhặt được gần bùng binh Hồ Con Rùa lúc chiều tối. Đã che thông tin số thẻ để bảo mật, người mất vui lòng mô tả họ tên đầy đủ và năm sinh khi gửi yêu cầu.",
      category: "documents",
      area: "Quận 3, TP.HCM",
      occurred_at: hoursAgo(14),
      created_at: hoursAgo(13),
      status: "open",
      hidden: false,
      ai_status: "ready",
      revision: 1,
    },
    {
      id: "rep-keys-04",
      owner_id: USER_AN.id,
      kind: "LOST",
      title: "Chùm chìa khóa Smartkey Honda kèm hai chìa khóa phòng",
      description:
        "Làm rơi khi chạy bộ buổi sáng quanh lối đi ven sông công viên Central Park. Chùm khóa có móc dây dù bện màu đen và một thẻ từ thang máy.",
      category: "keys",
      area: "Bình Thạnh, TP.HCM",
      occurred_at: hoursAgo(20),
      created_at: hoursAgo(19),
      status: "open",
      hidden: false,
      ai_status: "ready",
      revision: 1,
    },
    {
      id: "rep-pet-05",
      owner_id: USER_LINH.id,
      kind: "FOUND",
      title: "Bé mèo Anh lông ngắn màu xám xanh đeo vòng cổ chuông nhỏ",
      description:
        "Bé đi lạc vào sảnh chung cư khu Cảnh Đồi, rất quấn người và sạch sẽ. Hiện mình đang giữ tạm và cho ăn uống, chủ nuôi vui lòng gửi ảnh bé chụp ở nhà để nhận lại.",
      category: "pets",
      area: "Quận 7, TP.HCM",
      occurred_at: hoursAgo(26),
      created_at: hoursAgo(25),
      status: "open",
      hidden: false,
      ai_status: "ready",
      revision: 1,
    },
    {
      id: "rep-ipad-06",
      owner_id: USER_LINH.id,
      kind: "LOST",
      title: "iPad Air 5 màu xanh dương kèm bút cảm ứng trong túi chống sốc",
      description:
        "Bỏ quên ở dãy ghế sofa tầng trệt quán cà phê đường Sư Vạn Hạnh. Túi chống sốc vải nỉ xám đậm có ngăn khóa kéo bên ngoài.",
      category: "electronics",
      area: "Quận 10, TP.HCM",
      occurred_at: hoursAgo(32),
      created_at: hoursAgo(31),
      status: "open",
      hidden: false,
      ai_status: "ready",
      revision: 1,
    },
    {
      id: "rep-bag-07",
      owner_id: USER_AN.id,
      kind: "FOUND",
      title: "Balo vải canvas màu kem có huy hiệu cài trên nắp túi trước",
      description:
        "Khách để quên tại trạm chờ xe buýt đường Phan Xích Long. Bên trong có sổ tay bìa cứng và bình giữ nhiệt inox, không có giấy tờ ghi số điện thoại.",
      category: "bags",
      area: "Phú Nhuận, TP.HCM",
      occurred_at: hoursAgo(44),
      created_at: hoursAgo(43),
      status: "open",
      hidden: false,
      ai_status: "ready",
      revision: 1,
    },
    {
      id: "rep-watch-08",
      owner_id: USER_MINH.id,
      kind: "LOST",
      title: "Đồng hồ cơ mặt trắng dây da đen tuột chốt gần bến tàu",
      description:
        "Đồng hồ mặt tròn 38mm viền thép bạc, dây da đen có vết gập ở nấc thứ 3. Mặt sau có khắc dòng chữ kỷ niệm nhỏ.",
      category: "other",
      area: "Quận 1, TP.HCM",
      occurred_at: hoursAgo(52),
      created_at: hoursAgo(50),
      status: "open",
      hidden: false,
      ai_status: "ready",
      revision: 1,
    },
  ],
  media: [
    {
      id: "media-airpods-1",
      report_id: "rep-airpods-01",
      claim_id: null,
      owner_id: USER_MINH.id,
      created_at: hoursAgo(2.5),
    },
    {
      id: "media-wallet-2",
      report_id: "rep-wallet-02",
      claim_id: null,
      owner_id: USER_AN.id,
      created_at: hoursAgo(6),
    },
    {
      id: "media-idcard-3",
      report_id: "rep-docs-03",
      claim_id: null,
      owner_id: USER_LINH.id,
      created_at: hoursAgo(13),
    },
    {
      id: "media-keys-4",
      report_id: "rep-keys-04",
      claim_id: null,
      owner_id: USER_AN.id,
      created_at: hoursAgo(19),
    },
    {
      id: "media-ipad-6",
      report_id: "rep-ipad-06",
      claim_id: null,
      owner_id: USER_LINH.id,
      created_at: hoursAgo(31),
    },
    {
      id: "media-watch-8",
      report_id: "rep-watch-08",
      claim_id: null,
      owner_id: USER_MINH.id,
      created_at: hoursAgo(50),
    },
  ],
  claims: [
    {
      id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      report_id: "rep-airpods-01",
      claimant_id: USER_AN.id,
      lost_report_id: null,
      status: "approved",
      created_at: hoursAgo(2),
    },
    {
      id: "4d91b7e0-9c2a-41f8-8e12-998877665544",
      report_id: "rep-bag-07",
      claimant_id: USER_MINH.id,
      lost_report_id: null,
      status: "pending",
      created_at: hoursAgo(5),
    },
  ],
  claim_evidence: [
    {
      claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      evidence:
        "Tên kết nối Bluetooth của tai nghe là 'An-AirPodsPro', số serial cuối trong nắp hộp sạc là 4K9Q, tai bên phải có vết xước mảnh ở thân dưới.",
    },
    {
      claim_id: "4d91b7e0-9c2a-41f8-8e12-998877665544",
      evidence:
        "Sổ tay bên trong bìa vải xanh rêu, trang đầu có ghi tên Minh Nguyễn và lịch học tuần 12; bình giữ nhiệt màu bạc 500ml.",
    },
  ],
  messages: [
    {
      id: "msg-1",
      claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      sender_id: USER_AN.id,
      body: "Chào anh Minh, em vừa ngồi ôn bài ở tầng 2 thư viện lúc trưa nay thì để quên tai nghe ạ. Em cảm ơn anh nhiều!",
      created_at: hoursAgo(1.8),
    },
    {
      id: "msg-2",
      claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      sender_id: USER_MINH.id,
      body: "Chào An, số serial cuối 4K9Q và vết xước ở tai phải khớp đúng chiếc mình nhặt được rồi nhé.",
      created_at: hoursAgo(1.6),
    },
    {
      id: "msg-3",
      claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      sender_id: USER_AN.id,
      body: "Dạ mừng quá! Em đã đồng ý lịch hẹn ở cổng chính thư viện chiều nay, khi tới em nhắn anh liền ạ.",
      created_at: hoursAgo(1.2),
    },
  ],
  claim_contact_proposals: [],
  meetings: [
    {
      id: "mtg-airpods-1",
      claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      proposer_id: USER_MINH.id,
      place: "Sảnh cổng chính Thư viện KHTH, 69 Lý Tự Trọng, Quận 1",
      scheduled_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
      status: "accepted",
      created_at: hoursAgo(1.5),
    },
  ],
  notifications: [
    {
      id: "ntf-1",
      title: "An Trần đã đồng ý lịch hẹn nhận lại AirPods Pro 2 tại Quận 1",
      claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      report_id: "rep-airpods-01",
      is_read: false,
      created_at: hoursAgo(1.1),
    },
    {
      id: "ntf-2",
      title: "Tin nhắn mới từ An Trần trong yêu cầu nhận đồ #8f2a19c4",
      claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      report_id: "rep-airpods-01",
      is_read: false,
      created_at: hoursAgo(1.2),
    },
    {
      id: "ntf-3",
      title: "AI đã tìm thấy gợi ý đối ứng cho tin đăng tại Quận 1",
      claim_id: null,
      report_id: "rep-airpods-01",
      is_read: true,
      created_at: hoursAgo(2.4),
    },
    {
      id: "ntf-4",
      title: "Đã gửi yêu cầu nhận lại Balo vải canvas màu kem",
      claim_id: "4d91b7e0-9c2a-41f8-8e12-998877665544",
      report_id: "rep-bag-07",
      is_read: true,
      created_at: hoursAgo(5),
    },
  ],
  abuse_reports: [
    {
      id: "ab71c209-4e1a-4b92-8d10-112233445566",
      report_id: "rep-airpods-01",
      claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
      creator_id: USER_AN.id,
      reason: "Đã tới cổng thư viện đúng giờ nhưng chưa gặp được người giữ đồ, nhờ quản trị viên hỗ trợ kiểm tra lại lịch hẹn.",
      decision_reason: null,
      resolved: false,
      resolved_at: null,
      response_due_at: new Date(Date.now() + 36 * 3600_000).toISOString(),
      created_at: hoursAgo(4),
    },
    {
      id: "ab94f310-7c2b-4a81-9e22-778899001122",
      report_id: "rep-docs-03",
      claim_id: null,
      creator_id: USER_AN.id,
      reason: "Ảnh chụp giấy tờ vẫn còn lộ một phần mã QR góc dưới, đề nghị kiểm tra và ẩn tạm để bảo vệ thông tin cá nhân.",
      decision_reason: null,
      resolved: false,
      resolved_at: null,
      created_at: hoursAgo(9),
    },
  ],
  account_sanctions: [
    {
      id: "snc-01-9f4e2a1b",
      case_id: "ab71c209-4e1a-4b92-8d10-112233445566",
      user_id: USER_LINH.id,
      action: "warning",
      reason: "Nhắc nhở không đăng số điện thoại công khai trong phần mô tả tin đăng.",
      created_at: hoursAgo(28),
      expires_at: new Date(Date.now() + 5 * 86400_000).toISOString(),
      revoked_at: null,
      effective: true,
      appeal: "Mình đã chỉnh sửa lại nội dung mô tả và xóa số điện thoại khỏi bài đăng.",
      appeal_status: "pending",
      appeal_response: null,
    },
  ],
  audit_log: [
    {
      id: 3,
      actor_id: USER_MINH.id,
      action: "resolve_abuse",
      note: "Đã kiểm tra bài đăng ví da nâu, nội dung hợp lệ và không lộ thông tin nhạy cảm.",
      target: "rep-wallet-02",
      created_at: hoursAgo(3),
    },
    {
      id: 2,
      actor_id: USER_MINH.id,
      action: "hide",
      note: "Ẩn tạm bài đăng trùng lặp theo yêu cầu người đăng tin.",
      target: "rep-bag-07",
      created_at: hoursAgo(8),
    },
    {
      id: 1,
      actor_id: USER_MINH.id,
      action: "review_case",
      note: "Khởi tạo dữ liệu mô phỏng phục vụ kiểm thử giao diện quản trị LostLink.",
      target: "system",
      created_at: hoursAgo(18),
    },
  ],
};

let currentSession: Session | null = makeSession(USER_MINH);
const authListeners = new Set<(event: string, session: Session | null) => void>();
const realtimeListeners = new Map<string, Set<() => void>>();

function notifyRealtime(table: string) {
  const subs = realtimeListeners.get(table);
  if (subs) subs.forEach((cb) => cb());
}

function endMockContactSharing(claimId: string) {
  for (const proposal of db.claim_contact_proposals) {
    if (
      proposal.claim_id === claimId &&
      ["proposed", "accepted"].includes(proposal.status)
    ) {
      proposal.status = "revoked";
      proposal.value = null;
    }
  }
  notifyRealtime("claim_contact_proposals");
}

function emitAuth(event: string, session: Session | null) {
  currentSession = session;
  authListeners.forEach((cb) => cb(event, session));
}

class MockQuery implements PromiseLike<{ data: any; error: null; count: number | null }> {
  private table: string;
  private columns = "*";
  private wantCount = false;
  private filters: ((row: AnyRow) => boolean)[] = [];
  private sortCol: string | null = null;
  private sortAsc = true;
  private rangeFrom: number | null = null;
  private rangeTo: number | null = null;
  private limitCount: number | null = null;
  private singleMode: "none" | "single" | "maybe" = "none";

  constructor(table: string) {
    this.table = table;
  }

  select(cols = "*", opts?: { count?: "exact" }) {
    this.columns = cols;
    if (opts?.count === "exact") this.wantCount = true;
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push((row) => row[col] === val);
    return this;
  }

  is(col: string, val: null) {
    this.filters.push((row) => (row[col] ?? null) === val);
    return this;
  }

  not(col: string, operator: "is", val: null) {
    if (operator === "is") this.filters.push((row) => (row[col] ?? null) !== val);
    return this;
  }

  returns() {
    return this;
  }

  in(col: string, vals: unknown[]) {
    const set = new Set(vals);
    this.filters.push((row) => set.has(row[col]));
    return this;
  }

  ilike(col: string, pattern: string) {
    const clean = pattern.replace(/%/g, "").toLowerCase();
    this.filters.push((row) =>
      String(row[col] ?? "")
        .toLowerCase()
        .includes(clean),
    );
    return this;
  }

  textSearch(_col: string, query: string) {
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    this.filters.push((row) => {
      const hay = `${row.title ?? ""} ${row.description ?? ""} ${row.area ?? ""}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.sortCol = col;
    this.sortAsc = opts?.ascending ?? true;
    return this;
  }

  range(from: number, to: number) {
    this.rangeFrom = from;
    this.rangeTo = to;
    return this;
  }

  limit(n: number) {
    this.limitCount = n;
    return this;
  }

  single() {
    this.singleMode = "single";
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybe";
    return this;
  }

  private execute() {
    let rows = [...(db[this.table] ?? [])];
    if (this.table === "notifications") {
      const recipient = currentSession?.user.id ?? USER_MINH.id;
      rows = rows.filter((row) => !row.recipient || row.recipient === recipient);
    }
    if (this.table === "profiles" && this.columns.includes("membership:admins(")) {
      rows = rows.map((row) => ({
        ...row,
        membership: db.admins.find((admin) => admin.user_id === row.id) ?? null,
      }));
    }
    if (this.table === "abuse_reports" && this.columns.includes("report:reports(")) {
      rows = rows.map((row) => ({
        ...row,
        report: db.reports.find((r) => r.id === row.report_id) ?? null,
      }));
    }
    if (this.table === "account_sanctions" && this.columns.includes("user:profiles")) {
      rows = rows.map((row) => ({
        ...row,
        user: db.profiles.find((p) => p.id === row.user_id) ?? null,
      }));
    }
    if (this.table === "audit_log" && this.columns.includes("actor:profiles")) {
      rows = rows.map((row) => ({
        ...row,
        actor: db.profiles.find((p) => p.id === row.actor_id) ?? null,
      }));
    }
    for (const fn of this.filters) rows = rows.filter(fn);
    const total = rows.length;
    if (this.sortCol) {
      const col = this.sortCol;
      const dir = this.sortAsc ? 1 : -1;
      rows.sort((a, b) =>
        String(a[col] ?? "").localeCompare(String(b[col] ?? "")) * dir,
      );
    }
    if (this.rangeFrom !== null && this.rangeTo !== null) {
      rows = rows.slice(this.rangeFrom, this.rangeTo + 1);
    }
    if (this.limitCount !== null) {
      rows = rows.slice(0, this.limitCount);
    }
    if (this.table === "abuse_reports" && this.columns.includes("report:reports(")) {
      rows = rows.map((row) => ({
        ...row,
        report: db.reports.find((report) => report.id === row.report_id) ?? null,
      }));
    }
    if (this.singleMode === "single") {
      return {
        data: rows[0] ?? null,
        error: rows[0] ? null : ({ message: "Không tìm thấy dữ liệu" } as any),
        count: this.wantCount ? total : null,
      };
    }
    if (this.singleMode === "maybe") {
      return {
        data: rows[0] ?? null,
        error: null,
        count: this.wantCount ? total : null,
      };
    }
    return {
      data: rows,
      error: null,
      count: this.wantCount ? total : null,
    };
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

export const mockSupabase: any = {
  auth: {
    getSession: async () => ({ data: { session: currentSession }, error: null }),
    onAuthStateChange: (cb: (event: string, session: Session | null) => void) => {
      authListeners.add(cb);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              authListeners.delete(cb);
            },
          },
        },
      };
    },
    signInWithPassword: async ({ email }: { email: string; password: string }) => {
      const clean = email.trim().toLowerCase();
      const matched =
        clean.includes("an")
          ? USER_AN
          : clean.includes("linh")
            ? USER_LINH
            : {
                id: USER_MINH.id,
                email: clean || USER_MINH.email,
                display_name: clean
                  ? clean.split("@")[0].replace(/[._]/g, " ")
                  : USER_MINH.display_name,
              };
      const session = makeSession(matched);
      emitAuth("SIGNED_IN", session);
      return { data: { session, user: session.user }, error: null };
    },
    signUp: async ({
      email,
      options,
    }: {
      email: string;
      password: string;
      options?: { data?: { display_name?: string } };
    }) => {
      const session = makeSession({
        id: USER_MINH.id,
        email: email || USER_MINH.email,
        display_name: options?.data?.display_name || "Người dùng mới",
      });
      emitAuth("SIGNED_IN", session);
      return { data: { session, user: session.user }, error: null };
    },
    signOut: async () => {
      emitAuth("SIGNED_OUT", null);
      return { error: null };
    },
    updateUser: async () => ({ data: { user: currentSession?.user }, error: null }),
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    resend: async () => ({ data: {}, error: null }),
    exchangeCodeForSession: async () => ({ data: { session: currentSession }, error: null }),
    setSession: async () => ({ data: { session: currentSession }, error: null }),
    startAutoRefresh: () => {},
    stopAutoRefresh: () => {},
  },
  from: (table: string) => new MockQuery(table),
  channel: (_name: string) => {
    const cleanups: (() => void)[] = [];
    const ch = {
      on: (_type: string, filter: { table?: string }, cb: () => void) => {
        const tbl = filter?.table;
        if (tbl) {
          if (!realtimeListeners.has(tbl)) realtimeListeners.set(tbl, new Set());
          realtimeListeners.get(tbl)!.add(cb);
          cleanups.push(() => realtimeListeners.get(tbl)?.delete(cb));
        }
        return ch;
      },
      subscribe: (cb?: (status: string) => void) => {
        setTimeout(() => cb?.("SUBSCRIBED"), 10);
        return { _cleanups: cleanups };
      },
    };
    return ch;
  },
  removeChannel: async (ch?: { _cleanups?: (() => void)[] }) => {
    ch?._cleanups?.forEach((fn) => fn());
  },
};

export async function mockRpc<T = unknown>(
  name: string,
  args: Record<string, any> = {},
): Promise<T> {
  const userId = currentSession?.user.id ?? USER_MINH.id;
  const displayName =
    String(currentSession?.user.user_metadata?.display_name || USER_MINH.display_name);

  switch (name) {
    case "is_admin":
      return db.admins.some((admin) => admin.user_id === userId) as T;

    case "my_accountability":
      return {
        display_name: displayName,
        is_admin: db.admins.some((admin) => admin.user_id === userId),
        suspended: false,
        sanctions: db.account_sanctions,
        cases: db.abuse_reports.filter((x) => x.claim_id),
      } as T;

    case "report_author_name":
    case "report_author_names": {
      const batch = name === "report_author_names";
      const ids: string[] = batch ? (args.p_report_ids ?? []) : [args.p_report_id];
      const isAdmin = db.admins.some((admin) => admin.user_id === userId);
      const authors = db.reports
        .filter(
          (report) =>
            ids.includes(report.id) &&
            (!report.hidden || report.owner_id === userId || isAdmin),
        )
        .map((report) => {
          const authorName =
            report.owner_id === userId
              ? displayName
              : db.profiles.find((p) => p.id === report.owner_id)?.display_name;
          return {
            report_id: report.id,
            display_name:
              authorName &&
              !/(@|https?:\/\/|www\.|\d([\s().-]*\d){7,})/i.test(authorName)
                ? authorName
                : null,
          };
        });
      return (batch ? authors : (authors[0]?.display_name ?? null)) as T;
    }

    case "get_suggestions": {
      const target = db.reports.find((r) => r.id === args.p_report_id);
      if (!target) return [] as T;
      const opposite = target.kind === "LOST" ? "FOUND" : "LOST";
      const suggestions = db.reports
        .filter((r) => r.id !== target.id && r.status === "open" && !r.hidden)
        .sort((a, b) => {
          const scoreA =
            (a.kind === opposite ? 2 : 0) + (a.category === target.category ? 2 : 0);
          const scoreB =
            (b.kind === opposite ? 2 : 0) + (b.category === target.category ? 2 : 0);
          return scoreB - scoreA;
        })
        .slice(0, 3)
        .map((r) => ({
          ...r,
          reasons: [
            r.kind === opposite ? "Tin đối ứng" : "Cùng khu vực",
            r.category === target.category ? "Cùng loại đồ vật" : "Gợi ý ngữ nghĩa",
          ],
        }));
      return suggestions as T;
    }

    case "my_found_pin": {
      const found = db.reports.find((r) => r.id === args.p_report_id && r.owner_id === userId);
      return (found?.found_pin ? [found.found_pin] : []) as T;
    }

    case "save_report_with_found_pin":
    case "save_report": {
      const idx = db.reports.findIndex((r) => r.id === args.p_id);
      const next = {
        id: args.p_id,
        owner_id: userId,
        kind: args.p_kind,
        title: args.p_title,
        description: args.p_description,
        category: args.p_category,
        area: args.p_area,
        occurred_at: args.p_occurred_at,
        created_at: new Date().toISOString(),
        status: "open",
        hidden: false,
        ai_status: "ready",
        revision: idx >= 0 ? db.reports[idx].revision + 1 : 1,
        found_pin: args.p_lat != null && args.p_lng != null ? { lat: args.p_lat, lng: args.p_lng } : null,
      };
      if (idx >= 0) db.reports[idx] = next;
      else db.reports.unshift(next);
      return next.id as T;
    }

    case "archive_report": {
      const rep = db.reports.find((r) => r.id === args.p_report_id);
      if (rep) rep.status = "archived";
      return null as T;
    }

    case "my_report_activity": {
      const reports = db.reports.filter((r) => r.owner_id === userId && args.p_report_ids.includes(r.id));
      return await Promise.all(reports.map(async (r) => {
        const incoming = (c: AnyRow) => c.report_id === r.id;
        const related = db.claims.filter((c) =>
          (incoming(c) || (c.lost_report_id === r.id && c.claimant_id === userId)) &&
          ["disputed", "approved", "pending"].includes(c.status),
        );
        const pending = related.filter((c) => incoming(c) && c.status === "pending");
        const next = related.find((c) => c.status === "disputed")
          ?? related.find((c) => c.status === "approved") ?? pending[0] ?? related[0];
        return {
          report_id: r.id,
          pending_count: pending.length,
          next_claim_id: next?.id ?? null,
          next_claim_status: next?.status ?? null,
          awaiting_peer: Boolean(next && !incoming(next)),
          suggestion_count: r.status === "open" && !r.hidden && r.ai_status === "ready"
            ? (await mockRpc<AnyRow[]>("get_suggestions", { p_report_id: r.id })).length : 0,
        };
      })) as T;
    }

    case "mark_report_self_recovered": {
      const rep = db.reports.find((r) => r.id === args.p_report_id);
      if (!currentSession || !rep || rep.owner_id !== currentSession.user.id) {
        throw new Error("Bạn chỉ có thể cập nhật tin do mình đăng");
      }
      if (rep.self_recovered_at) return null as T;
      if (rep.kind !== "LOST" || rep.status !== "open" || rep.hidden) {
        throw new Error("Chỉ có thể ghi nhận tự tìm thấy với tin mất đang mở");
      }
      const claims = db.claims.filter((c) => c.report_id === rep.id || c.lost_report_id === rep.id);
      if (claims.some((c) => ["approved", "disputed"].includes(c.status))) {
        throw new Error("Hãy hủy hoặc giải quyết yêu cầu đang hoạt động trước");
      }
      for (const claim of claims) {
        if (claim.status === "pending") claim.status = "rejected";
      }
      rep.status = "archived";
      rep.ai_status = "disabled";
      rep.self_recovered_at = new Date().toISOString();
      notifyRealtime("reports");
      notifyRealtime("claims");
      return null as T;
    }

    case "delete_own_report": {
      const id = args.p_report_id;
      const rep = db.reports.find((r) => r.id === id);
      if (!currentSession || !rep || rep.owner_id !== currentSession.user.id) {
        throw new Error("Bạn chỉ có thể xóa tin do mình đăng");
      }
      if (rep.hidden || !["open", "archived"].includes(rep.status)) {
        throw new Error("Không thể xóa tin đã hoàn tất giao trả hoặc bị quản trị viên ẩn");
      }
      if (
        db.claims.some((c) => c.report_id === id || c.lost_report_id === id) ||
        db.abuse_reports.some((c) => c.report_id === id)
      ) {
        throw new Error("Không thể xóa vĩnh viễn vì tin có yêu cầu nhận, trả đồ hoặc hồ sơ kiểm duyệt");
      }
      for (const item of db.media) {
        if (item.report_id === id) mediaBlobs.delete(item.id);
      }
      db.reports = db.reports.filter((r) => r.id !== id);
      db.media = db.media.filter((m) => m.report_id !== id);
      db.notifications = db.notifications.filter((n) => n.report_id !== id);
      notifyRealtime("reports");
      notifyRealtime("notifications");
      return null as T;
    }

    case "submit_claim": {
      const id = `${Math.random().toString(16).slice(2, 10)}-4a1b-9c2d-e3f4567890ab`;
      db.claims.unshift({
        id,
        report_id: args.p_report_id,
        claimant_id: userId,
        lost_report_id: args.p_lost_report_id ?? null,
        status: "pending",
        created_at: new Date().toISOString(),
      });
      db.claim_evidence.push({
        claim_id: id,
        evidence: args.p_evidence,
      });
      notifyRealtime("claims");
      return id as T;
    }

    case "claim_participants": {
      const claim = db.claims.find((c) => c.id === args.p_claim_id);
      const rep = db.reports.find((r) => r.id === claim?.report_id);
      const ids = new Set([claim?.claimant_id, rep?.owner_id].filter(Boolean));
      const participants = Array.from(ids).map((pid) => {
        const p = db.profiles.find((x) => x.id === pid);
        return {
          id: pid,
          display_name:
            pid === userId ? displayName : p?.display_name || "Người dùng LostLink",
        };
      });
      return participants as T;
    }

    case "decide_claim": {
      const claim = db.claims.find((c) => c.id === args.p_claim_id);
      if (claim) {
        claim.status = args.p_approve ? "approved" : "rejected";
        notifyRealtime("claims");
      }
      return null as T;
    }

    case "withdraw_claim": {
      const claim = db.claims.find((c) => c.id === args.p_claim_id);
      if (claim) {
        claim.status = "withdrawn";
        endMockContactSharing(claim.id);
        notifyRealtime("claims");
      }
      return null as T;
    }

    case "dispute_claim": {
      const claim = db.claims.find((c) => c.id === args.p_claim_id);
      if (claim) {
        claim.status = "disputed";
        endMockContactSharing(claim.id);
        db.abuse_reports.unshift({
          id: `case-${Math.random().toString(36).slice(2, 8)}`,
          report_id: claim.report_id,
          claim_id: claim.id,
          reason: args.p_reason,
          resolved: false,
          created_at: new Date().toISOString(),
        });
        notifyRealtime("claims");
      }
      return null as T;
    }

    case "send_message": {
      db.messages.push({
        id: `msg-${Date.now()}`,
        claim_id: args.p_claim_id,
        sender_id: userId,
        body: args.p_body,
        created_at: new Date().toISOString(),
      });
      notifyRealtime("messages");
      return null as T;
    }

    case "list_claim_contacts": {
      const claim = db.claims.find((c) => c.id === args.p_claim_id);
      const report = db.reports.find((r) => r.id === claim?.report_id);
      if (!claim || ![claim.claimant_id, report?.owner_id].includes(userId))
        return [] as T;
      return db.claim_contact_proposals
        .filter((p) => p.claim_id === claim.id)
        .map((p) => ({
          ...p,
          value:
            claim.status === "approved" && !report?.hidden &&
            report?.status === "open" &&
            (p.proposer_id === userId || p.status === "accepted")
              ? p.value
              : null,
        })) as T;
    }

    case "propose_claim_contact": {
      const claim = db.claims.find((c) => c.id === args.p_claim_id);
      const report = db.reports.find((r) => r.id === claim?.report_id);
      if (
        claim?.status !== "approved" ||
        report?.status !== "open" || report.hidden ||
        ![claim.claimant_id, report.owner_id].includes(userId)
      )
        throw new Error("Chỉ có thể đề xuất liên lạc trong cuộc trò chuyện đang mở");
      const existing = db.claim_contact_proposals.filter(
        (p) => p.claim_id === claim.id && p.proposer_id === userId,
      );
      if (existing.some((p) => p.id === args.p_request_id))
        return args.p_request_id as T;
      if (existing.some((p) => ["proposed", "accepted"].includes(p.status)))
        throw new Error("Hãy thu hồi đề xuất hiện tại trước khi gửi đề xuất mới");
      db.claim_contact_proposals.push({
        id: args.p_request_id,
        claim_id: claim.id,
        proposer_id: userId,
        kind: args.p_kind,
        value:
          args.p_kind === "phone"
            ? args.p_value.replace(/[(). -]/g, "")
            : args.p_value,
        status: "proposed",
        created_at: new Date().toISOString(),
      });
      notifyRealtime("claim_contact_proposals");
      return args.p_request_id as T;
    }

    case "answer_claim_contact": {
      const proposal = db.claim_contact_proposals.find(
        (p) => p.id === args.p_proposal_id,
      );
      const claim = db.claims.find((c) => c.id === proposal?.claim_id);
      const report = db.reports.find((r) => r.id === claim?.report_id);
      if (
        !proposal || !claim || ![claim.claimant_id, report?.owner_id].includes(userId)
      )
        throw new Error("Không có quyền cập nhật đề xuất này");
      if (
        args.p_action === "revoke" &&
        proposal.proposer_id === userId &&
        ["proposed", "accepted"].includes(proposal.status)
      ) {
        proposal.status = "revoked";
      } else if (
        claim.status === "approved" && report?.status === "open" && !report.hidden &&
        proposal.proposer_id !== userId && proposal.status === "proposed" &&
        ["accept", "decline"].includes(args.p_action)
      ) {
        proposal.status = args.p_action === "accept" ? "accepted" : "declined";
      } else {
        throw new Error("Bạn không thể thực hiện thao tác này");
      }
      if (proposal.status !== "accepted") proposal.value = null;
      notifyRealtime("claim_contact_proposals");
      return null as T;
    }

    case "propose_meeting": {
      db.meetings.unshift({
        id: `mtg-${Date.now()}`,
        claim_id: args.p_claim_id,
        proposer_id: userId,
        place: args.p_place,
        maps_url: args.p_maps_url || null,
        scheduled_at: args.p_scheduled_at,
        status: "proposed",
        created_at: new Date().toISOString(),
      });
      notifyRealtime("meetings");
      return null as T;
    }

    case "answer_meeting": {
      const mtg = db.meetings.find((m) => m.id === args.p_meeting_id);
      if (mtg) {
        mtg.status = args.p_accept ? "accepted" : "cancelled";
        notifyRealtime("meetings");
      }
      return null as T;
    }

    case "complete_handover": {
      const claim = db.claims.find((c) => c.id === args.p_claim_id);
      if (claim) {
        claim.status = "completed";
        endMockContactSharing(claim.id);
        const rep = db.reports.find((r) => r.id === claim.report_id);
        if (rep) rep.status = "returned";
        db.notifications.unshift({
          id: `ntf-${Date.now()}`,
          title: `Đã xác nhận hoàn tất bàn giao đồ vật (${rep?.title ?? "Yêu cầu"})`,
          claim_id: claim.id,
          report_id: claim.report_id,
          is_read: false,
          created_at: new Date().toISOString(),
        });
        notifyRealtime("claims");
        notifyRealtime("notifications");
      }
      return null as T;
    }

    case "mark_notification": {
      const ntf = db.notifications.find(
        (n) => n.id === args.p_id && (!n.recipient || n.recipient === userId),
      );
      if (ntf) ntf.is_read = true;
      return null as T;
    }

    case "report_abuse": {
      db.abuse_reports.unshift({
        id: `ab-${Date.now()}`,
        report_id: args.p_report_id,
        claim_id: null,
        creator_id: userId,
        reason: args.p_reason,
        resolved: false,
        created_at: new Date().toISOString(),
      });
      return null as T;
    }

    case "admin_case_activity": {
      const days = Math.max(1, Number(args.p_days) || 7);
      const out = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400_000);
        const day = d.toISOString().slice(0, 10);
        out.push({
          day,
          received: (i * 2 + 1) % 4 + (i === 0 ? 2 : 0),
          processed: (i + 2) % 3 + (i % 2),
        });
      }
      return out as T;
    }

    case "admin_post_activity": {
      const days = Math.max(1, Number(args.p_days) || 7);
      const out = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400_000);
        const day = d.toISOString().slice(0, 10);
        out.push({
          day,
          lost: ((i + 1) % 3) + 1,
          found: ((i + 2) % 3) + 1,
        });
      }
      return out as T;
    }

    case "admin_action": {
      let changedPost: AnyRow | undefined;
      if (args.p_action === "hide" || args.p_action === "unhide") {
        const rep = db.reports.find((r) => r.id === args.p_target);
        const hide = args.p_action === "hide";
        if (rep && Boolean(rep.hidden) !== hide) {
          rep.hidden = hide;
          changedPost = rep;
        }
      } else if (args.p_action === "resolve_abuse" || args.p_action === "resolve_abuse_hide") {
        const ab = db.abuse_reports.find((x) => x.id === args.p_target);
        if (ab) {
          ab.resolved = true;
          ab.decision_reason = args.p_note;
          if (args.p_action === "resolve_abuse_hide") {
            const rep = db.reports.find((r) => r.id === ab.report_id);
            if (rep && !rep.hidden) {
              rep.hidden = true;
              changedPost = rep;
            }
          }
        }
      } else if (args.p_action === "restore") {
        const profile = db.profiles.find((p) => p.id === args.p_target);
        if (profile) profile.suspended = false;
      }
      db.audit_log.unshift({
        id: db.audit_log.length + 1,
        action: args.p_action,
        note: args.p_note,
        target: args.p_target,
        created_at: new Date().toISOString(),
      });
      if (changedPost) {
        db.notifications.unshift({
          id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          recipient: changedPost.owner_id,
          title: `Tin “${changedPost.title}” đã ${changedPost.hidden ? "bị ẩn" : "được bỏ ẩn"}`,
          body: changedPost.hidden
            ? (args.p_owner_message?.trim() ||
              "Quản trị viên đã ẩn tin sau khi xem xét nội dung.")
            : null,
          report_id: changedPost.id,
          claim_id: null,
          is_read: false,
          created_at: new Date().toISOString(),
        });
        notifyRealtime("notifications");
      }
      return null as T;
    }

    case "case_record": {
      const c = db.abuse_reports.find((x) => x.id === args.p_case_id) ?? {
        id: args.p_case_id,
        claim_id: "8f2a19c4-3b1e-4d91-b7e0-112233445566",
        reason: "Báo cáo kiểm tra bàn giao",
        resolved: false,
      };
      return {
        case: c,
        participants: [
          { id: USER_MINH.id, display_name: USER_MINH.display_name },
          { id: USER_AN.id, display_name: USER_AN.display_name },
        ],
        statements: [],
        meetings: db.meetings.filter((m) => m.claim_id === c.claim_id),
        events: [],
        sanction: null,
      } as T;
    }

    default:
      return null as T;
  }
}

export async function mockApi(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const method = (options.method || "GET").toUpperCase();

  if (path.startsWith("/media/") && method === "GET") {
    const id = path.slice("/media/".length);
    if (!db.media.some((m) => m.id === id)) {
      throw new Error("Không tìm thấy ảnh");
    }
    const blob =
      mediaBlobs.get(id) ??
      new Blob(
        [
          makeGeometricSvg({
            bg1: "#eef4fb",
            bg2: "#dbe8f8",
            accent: "#1e3a5f",
            badge: "LostLink",
            glyph: "earbuds",
          }),
        ],
        { type: "image/svg+xml" },
      );
    return new Response(blob, { status: 200 });
  }

  if (path.startsWith("/media/") && method === "DELETE") {
    const id = path.slice("/media/".length);
    mediaBlobs.delete(id);
    db.media = db.media.filter((m) => m.id !== id);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  if (path === "/media" && method === "POST") {
    const form = options.body as FormData | undefined;
    const mediaId = String(form?.get("media_id") || `media-${Date.now()}`);
    const reportId = form?.get("report_id") ? String(form.get("report_id")) : null;
    const claimId = form?.get("claim_id") ? String(form.get("claim_id")) : null;
    const file = form?.get("file");
    if (file instanceof Blob) {
      mediaBlobs.set(mediaId, file);
    }
    db.media.push({
      id: mediaId,
      report_id: reportId,
      claim_id: claimId,
      owner_id: currentSession?.user.id ?? USER_MINH.id,
      created_at: new Date().toISOString(),
    });
    return new Response(JSON.stringify({ id: mediaId }), { status: 200 });
  }

  if (path === "/search" && method === "POST") {
    const form = options.body as FormData | undefined;
    const q = String(form?.get("text") || "")
      .trim()
      .toLowerCase();
    const kind = String(form?.get("kind") || "");
    const category = String(form?.get("category") || "");
    const area = String(form?.get("area") || "")
      .trim()
      .toLowerCase();

    const results = db.reports
      .filter((r) => r.status === "open" && !r.hidden)
      .filter((r) => (!kind ? true : r.kind === kind))
      .filter((r) => (!category ? true : r.category === category))
      .filter((r) => (!area ? true : r.area.toLowerCase().includes(area)))
      .map((r) => {
        const hay = `${r.title} ${r.description} ${r.area}`.toLowerCase();
        const terms = q.split(/\s+/).filter(Boolean);
        const hits = terms.filter((t) => hay.includes(t)).length;
        const reasons: string[] = [];
        if (hits > 0) reasons.push("Khớp đặc điểm mô tả");
        if (category && r.category === category) reasons.push("Cùng loại đồ vật");
        if (!reasons.length) reasons.push("Tương đồng ngữ nghĩa AI");
        return { report: { ...r, reasons }, score: hits };
      })
      .sort((a, b) => b.score - a.score)
      .map((x) => x.report);

    return new Response(
      JSON.stringify({
        results,
        notice: "Gợi ý AI kết hợp ngữ nghĩa & đặc điểm thị giác",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  if (path === "/analyze-photo" && method === "POST") {
    return new Response(
      JSON.stringify({
        suggested_category: "electronics",
        suggested_tags: ["màu sáng", "vỏ bảo vệ", "nhỏ gọn"],
        sensitive_document: false,
        quality_notice: null,
        notice: "AI đã gợi ý nhóm đồ vật từ ảnh",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  return new Response(JSON.stringify({ ok: true }), { status: 200 });
}
