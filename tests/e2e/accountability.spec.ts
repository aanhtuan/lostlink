import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { signInAdmin } from "./admin-sign-in";
import { randomBytes, randomUUID } from "node:crypto";

// Isolated synthetic identities; never suspend retained demo accounts.
const cfg = Object.fromEntries(
  fs
    .readFileSync(process.env.LOSTLINK_TEST_ENV || "services/ai/.env", "utf8")
    .split("\n")
    .filter((x) => x.includes("=") && !x.startsWith("#"))
    .map((x) => {
      const i = x.indexOf("=");
      return [x.slice(0, i), x.slice(i + 1)];
    }),
);
if (
  ![
    "http://127.0.0.1:56321",
    "http://localhost:56321",
    "http://127.0.0.1:57321",
    "http://127.0.0.1:59321",
  ].includes(cfg.SUPABASE_URL)
)
  throw new Error("Local LostLink tests only");
const demo = JSON.parse(
  fs.readFileSync(
    process.env.LOSTLINK_TEST_ACCOUNTS || "artifacts/local-demo.json",
    "utf8",
  ),
);
type Identity = {
  id: string;
  name: string;
  email: string;
  password: string;
  token: string;
};
async function api(path: string, token: string, body: unknown) {
  const response = await fetch(cfg.SUPABASE_URL + path, {
    method: "POST",
    headers: {
      apikey: cfg.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(`Fixture request failed (${response.status})`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
async function rpc(token: string, name: string, args: unknown = {}) {
  return api(`/rest/v1/rpc/${name}`, token, args);
}
async function identity(name: string): Promise<Identity> {
  const email = `accountability-${randomUUID()}@example.test`,
    password = randomBytes(20).toString("hex");
  const response = await fetch(cfg.SUPABASE_URL + "/auth/v1/admin/users", {
    method: "POST",
    headers: {
      apikey: cfg.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${cfg.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: name },
    }),
  });
  if (!response.ok) throw new Error("Cannot create local fixture identity");
  const { id } = await response.json();
  const login = await api(
    "/auth/v1/token?grant_type=password",
    cfg.SUPABASE_ANON_KEY,
    { email, password },
  );
  return { id, name, email, password, token: login.access_token };
}
async function login(page: Page, user: { email: string; password: string }) {
  await page.goto("/auth");
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(user.email);
  await page
    .getByRole("textbox", { name: "Mật khẩu (ít nhất 8 ký tự)", exact: true })
    .fill(user.password);
  await page
    .getByRole("button", { name: "Đăng nhập", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "Đăng tin", exact: true }),
  ).toBeVisible();
}
async function setup() {
  const tag = randomUUID().slice(0, 8);
  const holder = await identity(`Người giao ${tag}`),
    recipient = await identity(`Người nhận ${tag}`);
  const found = await rpc(holder.token, "save_report", {
    p_id: randomUUID(),
    p_kind: "FOUND",
    p_title: `Ví demo Đà Nẵng ${tag}`,
    p_description: "Ví màu nâu nhặt được ở quầy tiếp nhận công cộng Đà Nẵng.",
    p_category: "bags",
    p_area: "Đà Nẵng",
    p_occurred_at: new Date().toISOString(),
  });
  const claimId = await rpc(recipient.token, "submit_claim", {
    p_report_id: found,
    p_evidence: "Bằng chứng riêng không chia sẻ cho quản trị viên 7391.",
    p_lost_report_id: null,
    p_request_id: randomUUID(),
  });
  await rpc(holder.token, "decide_claim", {
    p_claim_id: claimId,
    p_approve: true,
  });
  const meeting = await rpc(holder.token, "propose_meeting", {
    p_claim_id: claimId,
    p_place: "Quầy tiếp nhận công cộng Đà Nẵng",
    p_scheduled_at: new Date(Date.now() + 86400000).toISOString(),
    p_request_id: randomUUID(),
  });
  await rpc(recipient.token, "answer_meeting", {
    p_meeting_id: meeting,
    p_accept: true,
  });
  return { holder, recipient, claimId, found };
}

test("admin can review a reported post, audit the decision and restore visibility", async ({
  browser,
}) => {
  const author = await identity("Người đăng thử nghiệm");
  const reporter = await identity("Người báo cáo thử nghiệm");
  const title = `Túi thử kiểm duyệt ${randomUUID().slice(0, 8)}`;
  const reason = `Nội dung báo cáo cho ${title}`;
  const decision = `Đã xem nội dung và ẩn ${title}`;
  const ownerMessage = "Tin có thông tin cá nhân cần được gỡ khỏi nội dung.";
  const post = await rpc(author.token, "save_report", {
    p_id: randomUUID(),
    p_kind: "FOUND",
    p_title: title,
    p_description: "Tin tổng hợp dùng để kiểm thử luồng quản trị.",
    p_category: "bags",
    p_area: "Đà Nẵng",
    p_occurred_at: new Date().toISOString(),
  });
  const ordinary = await browser.newPage();
  const owner = await browser.newPage({ reducedMotion: "reduce" });
  const admin = await browser.newPage({
    viewport: { width: 1280, height: 1200 },
    reducedMotion: "reduce",
  });
  const consoleErrors: string[] = [];
  admin.on("pageerror", (error) => consoleErrors.push(error.message));
  admin.on("console", (message) => {
    if (
      message.type() === "error" &&
      message.text().startsWith("Unexpected text node")
    ) {
      consoleErrors.push(message.text());
    }
  });
  try {
    await login(ordinary, reporter);
    await ordinary.goto(`/report/${post}`);
    await ordinary
      .getByRole("textbox", { name: "Lý do báo cáo", exact: true })
      .fill(reason);
    await ordinary
      .getByRole("button", { name: "Gửi quản trị viên", exact: true })
      .click();
    await expect(
      ordinary.getByText("Đã gửi báo cáo cho quản trị viên.", { exact: true }),
    ).toBeVisible();
    await ordinary.goto("/admin");
    await expect(
      ordinary.getByText("Tài khoản của bạn không có quyền quản trị", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      ordinary.getByRole("button", { name: "Tin bị báo cáo", exact: true }),
    ).toHaveCount(0);

    await signInAdmin(admin, demo.admin);
    await admin.goto("/admin");
    await admin
      .getByRole("button", { name: "Mở hàng đợi hồ sơ", exact: true })
      .click();
    await expect(
      admin.getByRole("button", { name: "Tất cả hồ sơ", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      admin.getByRole("heading", { name: "Hàng đợi hồ sơ" }),
    ).toBeVisible();
    const queueRow = admin.getByRole("button", {
      name: new RegExp(`^Xem hồ sơ: ${title},`),
    });
    await expect(queueRow).toBeVisible();
    await expect(
      admin.getByRole("button", {
        name: "Ẩn tin và đóng báo cáo",
        exact: true,
      }),
    ).toHaveCount(0);
    await admin.screenshot({ path: "artifacts/admin-queue-mvp.png" });
    await admin.getByRole("button", { name: "Tổng quan", exact: true }).click();
    await admin
      .getByRole("button", { name: "Tin bị báo cáo", exact: true })
      .click();
    await queueRow.click();
    const details = admin.getByRole("heading", {
      name: "Chi tiết hồ sơ",
      exact: true,
    });
    await expect(details).toBeFocused();
    await expect(admin.getByText(reason, { exact: true })).toBeVisible();
    await admin
      .getByRole("button", { name: "Ẩn tin và đóng báo cáo", exact: true })
      .click();
    const confirm = admin.getByRole("button", {
      name: "Xác nhận thao tác",
      exact: true,
    });
    await expect(confirm).toBeDisabled();
    await admin
      .getByRole("textbox", { name: "Lý do xử lý", exact: true })
      .fill(decision);
    await expect(confirm).toBeDisabled();
    await admin
      .getByRole("textbox", { name: "Lý do gửi chủ tin", exact: true })
      .fill(ownerMessage);
    await admin.screenshot({
      path: "artifacts/admin-review.png",
      fullPage: true,
    });
    await confirm.click();
    await expect(
      admin
        .getByRole("status")
        .filter({ hasText: /Đã lưu quyết định về tin đăng/ }),
    ).toBeVisible();
    await expect(
      admin.getByText(`Lý do xử lý: ${decision}`, { exact: true }),
    ).toBeVisible();
    await expect(admin.getByText("Đã ẩn", { exact: true })).toBeVisible();
    await expect(confirm).toHaveCount(0);

    await admin
      .getByRole("button", { name: "Về hàng đợi", exact: true })
      .click();
    await expect(admin.getByText("Hồ sơ chờ lâu nhất trước")).toBeVisible();
    await expect(admin.getByText("Đang tải…", { exact: true })).toHaveCount(0);
    await expect(queueRow).toHaveCount(0);
    await admin.getByRole("button", { name: "Đã xử lý", exact: true }).click();
    await queueRow.click();
    await expect(
      admin.getByText(`Lý do xử lý: ${decision}`, { exact: true }),
    ).toBeVisible();
    const publicPost = await fetch(
      cfg.SUPABASE_URL + `/rest/v1/reports?select=id&id=eq.${post}`,
      {
        headers: {
          apikey: cfg.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${reporter.token}`,
        },
      },
    );
    expect(publicPost.ok).toBeTruthy();
    expect(await publicPost.json()).toEqual([]);
    await login(owner, author);
    await owner.setViewportSize({ width: 375, height: 850 });
    await owner.goto("/notifications");
    const hiddenNotice = owner.getByTestId(/^notification-/).filter({
      has: owner.getByRole("heading", {
        name: `Tin “${title}” đã bị ẩn`,
        exact: true,
      }),
    });
    await expect(
      hiddenNotice.getByText(ownerMessage, { exact: true }),
    ).toBeVisible();
    await expect(hiddenNotice.getByText(decision, { exact: true })).toHaveCount(0);
    await expect(hiddenNotice.getByText(reason, { exact: true })).toHaveCount(0);
    await hiddenNotice.getByRole("button", { name: "Xem cập nhật" }).click();
    await expect(owner).toHaveURL(`/report/${post}`);
    await expect(owner.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await admin.getByRole("button", { name: "Nhật ký", exact: true }).click();
    await expect(admin.getByText(decision, { exact: true })).toHaveCount(2);

    await admin.getByRole("button", { name: "Tin đăng", exact: true }).click();
    await admin
      .getByRole("textbox", { name: "Tên tin đăng", exact: true })
      .fill(title);
    await admin.getByRole("button", { name: "Tìm kiếm", exact: true }).click();
    await admin.getByRole("button", { name: "Đã ẩn", exact: true }).click();
    const result = admin.getByTestId("admin-post-row").filter({
      has: admin.getByText(title, { exact: true }),
    });
    await admin.getByRole("button", { name: "Báo mất", exact: true }).click();
    await expect(
      admin.getByText("Không tìm thấy tin. Thử đổi từ khóa hoặc bộ lọc."),
    ).toBeVisible();
    await admin.getByRole("button", { name: "Nhặt được", exact: true }).click();
    await expect(result).toBeVisible();
    await expect(
      result.getByRole("textbox", { name: "Lý do xử lý", exact: true }),
    ).toHaveCount(0);
    await result
      .getByRole("button", { name: "Hiện lại tin", exact: true })
      .click();
    await result
      .getByRole("textbox", { name: "Lý do xử lý", exact: true })
      .fill("Đã xem xét lại và khôi phục hiển thị.");
    await result
      .getByRole("button", { name: "Xác nhận thao tác", exact: true })
      .click();
    await expect(result).toHaveCount(0);
    await admin
      .getByRole("button", { name: "Không bị ẩn", exact: true })
      .click();
    await expect(
      result.getByRole("button", { name: "Ẩn tin", exact: true }),
    ).toBeVisible();
    await owner.goto("/notifications");
    await expect(
      owner.getByRole("heading", {
        name: `Tin “${title}” đã được bỏ ẩn`,
        exact: true,
      }),
    ).toBeVisible();
    await admin.screenshot({
      path: "artifacts/admin-moderation.png",
      fullPage: true,
    });
    expect(consoleErrors).toEqual([]);
  } finally {
    await Promise.all([admin.close(), ordinary.close(), owner.close()]);
  }
});

test("holder delivery, nonreceipt, both statements, reviewed suspension, appeal and revocation", async ({
  browser,
}) => {
  const fixture = await setup();
  const holderContext = await browser.newContext(),
    recipientContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
      reducedMotion: "reduce",
    }),
    adminContext = await browser.newContext({
      viewport: { width: 1280, height: 1000 },
      reducedMotion: "reduce",
    });
  const holder = await holderContext.newPage(),
    recipient = await recipientContext.newPage(),
    admin = await adminContext.newPage();
  const errors: string[] = [];
  for (const p of [holder, recipient, admin])
    p.on("pageerror", (e) => errors.push(e.message));
  try {
    await login(holder, fixture.holder);
    await login(recipient, fixture.recipient);
    await signInAdmin(admin, demo.admin);
    await holder.goto(`/claim/${fixture.claimId}`);
    await recipient.goto(`/claim/${fixture.claimId}`);
    await expect(
      recipient.getByText("Người giao sẽ xác nhận sau khi đưa đồ.", {
        exact: false,
      }),
    ).toBeVisible();
    await holder
      .getByRole("button", { name: "Xác nhận đã giao đồ", exact: true })
      .click();
    await expect(
      recipient.getByRole("heading", {
        name: "Giao trả đã hoàn tất",
        exact: true,
      }),
    ).toBeVisible();
    await expect(recipient.getByTestId("handover-code")).toHaveCount(0);
    await recipient
      .getByRole("textbox", { name: "Nội dung tranh chấp", exact: true })
      .fill("Tôi chưa nhận được đồ dù người giao đã báo đã giao.");
    await recipient
      .getByRole("button", {
        name: "Tôi chưa nhận được đồ / Báo cáo vấn đề",
        exact: true,
      })
      .click();
    await expect
      .poll(async () =>
        (await rpc(fixture.recipient.token, "my_accountability")).cases.some(
          (c: { claim_id: string }) => c.claim_id === fixture.claimId,
        ),
      )
      .toBe(true);
    const summary = await rpc(fixture.recipient.token, "my_accountability");
    const caseId = summary.cases.find(
      (c: { claim_id: string }) => c.claim_id === fixture.claimId,
    ).id;
    expect(summary.sanctions).toHaveLength(0);
    const recipientCase = recipient.getByTestId(`case-${caseId}`);
    await recipientCase
      .getByRole("button", { name: "Mở hồ sơ và giải trình", exact: true })
      .click();
    await recipientCase
      .getByRole("textbox", {
        name: "Giải trình của bạn (10–2000 ký tự)",
        exact: true,
      })
      .fill("Tôi đến điểm hẹn nhưng chưa được nhận lại đồ vật.");
    await recipientCase
      .getByRole("button", { name: "Gửi / cập nhật giải trình", exact: true })
      .click();
    await holder
      .getByRole("button", { name: "Làm mới trạng thái", exact: true })
      .click();
    const holderCase = holder.getByTestId(`case-${caseId}`);
    await expect(holderCase).toBeVisible();
    await holderCase
      .getByRole("button", { name: "Mở hồ sơ và giải trình", exact: true })
      .click();
    const holderStatement = holderCase.getByRole("textbox", {
      name: "Giải trình của bạn (10–2000 ký tự)",
      exact: true,
    });
    const holderDraft =
      "Tôi đề nghị đối chiếu lại thời gian và bằng chứng bàn giao.";
    await holderStatement.fill(holderDraft);
    const refreshed = holder.waitForResponse(
      (response) =>
        response.url().endsWith("/rpc/case_record") && response.ok(),
    );
    await holder
      .getByRole("button", { name: "Làm mới trạng thái", exact: true })
      .click();
    await refreshed;
    await expect(holderStatement).toHaveValue(holderDraft);
    await holderCase
      .getByRole("button", { name: "Gửi / cập nhật giải trình", exact: true })
      .click();
    await admin.goto("/admin");
    await admin
      .getByRole("button", { name: "Xem tranh chấp bàn giao", exact: true })
      .click();
    await admin
      .getByTestId(`admin-queue-${caseId}`)
      .getByRole("button", { name: /^Xem hồ sơ:/ })
      .click();
    const adminCase = admin.getByTestId(`case-${caseId}`);
    await expect(
      adminCase.getByText("Tôi đến điểm hẹn nhưng chưa được nhận lại đồ vật.", {
        exact: false,
      }),
    ).toBeVisible();
    await expect(
      admin.getByText(
        "Bằng chứng riêng không chia sẻ cho quản trị viên 7391.",
        { exact: true },
      ),
    ).toHaveCount(0);
    await expect(
      adminCase.getByText("Lịch hẹn:", { exact: false }),
    ).toBeVisible();
    await expect(
      adminCase.getByText("Quầy tiếp nhận công cộng Đà Nẵng", { exact: false }),
    ).toHaveCount(0);
    await adminCase
      .getByRole("textbox", { name: "Căn cứ đã xác minh", exact: true })
      .fill(
        "Căn cứ tổng hợp sau khi trao đổi hai bên. Đây là quyết định demo để kiểm tra khiếu nại.",
      );
    await adminCase
      .getByRole("textbox", {
        name: "Lý do quyết định gửi cho hai bên",
        exact: true,
      })
      .fill(
        "Quyết định đình chỉ demo, có quyền giải trình và yêu cầu xem lại.",
      );
    await adminCase
      .getByRole("button", { name: "Mở lại yêu cầu", exact: true })
      .click();
    await adminCase
      .getByRole("button", { name: "Đình chỉ hoạt động 7 ngày", exact: true })
      .click();
    await adminCase
      .getByRole("button", {
        name: `Xử lý: ${fixture.holder.name}`,
        exact: true,
      })
      .click();
    await expect(
      adminCase.getByRole("button", {
        name: "Xem lại quyết định",
        exact: true,
      }),
    ).toBeDisabled();
    await adminCase
      .getByRole("button", {
        name: "Xác nhận đã cho cả hai bên cơ hội giải trình",
        exact: true,
      })
      .click();
    await adminCase
      .getByRole("button", { name: "Xem lại quyết định", exact: true })
      .click();
    await expect(
      adminCase.getByText(
        "Hai bên sẽ hẹn lại. Xác nhận giao đồ cũ không còn hiệu lực.",
        { exact: false },
      ),
    ).toBeVisible();
    await adminCase
      .getByRole("button", { name: "Lưu quyết định đã xem xét", exact: true })
      .click();
    await expect(
      admin
        .getByRole("status")
        .filter({ hasText: /Đã lưu quyết định tranh chấp/ }),
    ).toBeVisible();
    await expect(
      adminCase.getByText("Đã có quyết định", { exact: true }),
    ).toBeVisible();
    await admin
      .getByRole("button", { name: "Về hàng đợi", exact: true })
      .click();
    await expect(admin.getByTestId(`admin-queue-${caseId}`)).toHaveCount(0);
    await admin.getByRole("button", { name: "Đã xử lý", exact: true }).click();
    await admin
      .getByTestId(`admin-queue-${caseId}`)
      .getByRole("button", { name: /^Xem hồ sơ:/ })
      .click();
    await expect(
      adminCase.getByText("Đã có quyết định", { exact: true }),
    ).toBeVisible();
    await expect
      .poll(
        async () =>
          (await rpc(fixture.holder.token, "my_accountability")).suspended,
      )
      .toBe(true);
    await holder.goto("/account");
    await expect(
      holder.getByText("Hoạt động tài khoản đang tạm dừng.", {
        exact: false,
      }),
    ).toBeVisible();
    await holder
      .getByRole("textbox", { name: "Lý do khiếu nại quyết định", exact: true })
      .fill("Tôi có thông tin mới và đề nghị thu hồi quyết định demo này.");
    await holder
      .getByRole("button", { name: "Gửi khiếu nại quyết định", exact: true })
      .click();
    await expect(
      holder.getByText("Đang chờ xét khiếu nại", { exact: true }),
    ).toBeVisible();
    await admin.getByRole("button", { name: "Tài khoản", exact: true }).click();
    await admin
      .getByRole("textbox", { name: "Tên tài khoản", exact: true })
      .fill(fixture.holder.id);
    await admin.getByRole("button", { name: "Tìm kiếm", exact: true }).click();
    await admin
      .getByRole("button", {
        name: `Xem hồ sơ tài khoản: ${fixture.holder.name}`,
        exact: true,
      })
      .press("Enter");
    await expect(
      admin.getByText(`Mã tài khoản: ${fixture.holder.id}`, { exact: true }),
    ).toBeVisible();
    await expect(
      admin.getByText("Đang áp dụng", { exact: true }),
    ).toBeVisible();
    await expect(
      admin.getByText("Có khiếu nại chờ xét", { exact: true }),
    ).toBeVisible();
    await admin.screenshot({
      path: "artifacts/admin-account-detail.png",
      fullPage: true,
    });
    await admin
      .getByRole("button", { name: "Giao diện sáng", exact: true })
      .click();
    await admin.setViewportSize({ width: 375, height: 812 });
    const details = admin.getByRole("heading", {
      name: "Hồ sơ tài khoản",
      exact: true,
    });
    await details.scrollIntoViewIfNeeded();
    await expect(details).toBeInViewport();
    await expect
      .poll(() => admin.evaluate(() => document.documentElement.scrollWidth))
      .toBe(375);
    await admin.screenshot({ path: "artifacts/admin-account-mobile.png" });
    await admin.setViewportSize({ width: 1280, height: 1000 });
    await admin
      .getByRole("button", { name: "Xem chế tài và khiếu nại", exact: true })
      .click();
    await expect(
      admin.getByText(`Đang xem: ${fixture.holder.name}`, { exact: true }),
    ).toBeVisible();
    await admin
      .getByRole("button", { name: "Khiếu nại chờ xét", exact: true })
      .click();
    const sanction = admin.getByTestId(`case-${caseId}`).locator("..");
    await expect(
      sanction.getByText("Khiếu nại: Tôi có thông tin mới", { exact: false }),
    ).toBeVisible();
    await sanction
      .getByRole("textbox", {
        name: "Lý do xét lại hoặc thu hồi quyết định",
        exact: true,
      })
      .fill("Đã đối chiếu thông tin bổ sung, thu hồi quyết định demo.");
    await sanction
      .getByRole("button", { name: "Chọn thu hồi quyết định", exact: true })
      .click();
    await sanction
      .getByRole("button", { name: "Xác nhận kết quả xét lại", exact: true })
      .click();
    await expect(sanction).toHaveCount(0);
    await admin
      .getByRole("button", { name: "Về hồ sơ tài khoản", exact: true })
      .click();
    await expect(
      admin.getByRole("textbox", { name: "Tên tài khoản", exact: true }),
    ).toHaveValue(fixture.holder.id);
    await expect(admin.getByText("Đã thu hồi", { exact: true })).toBeVisible();
    await holder
      .getByRole("button", { name: "Làm mới hồ sơ tài khoản", exact: true })
      .click();
    await expect(
      holder.getByText("Đã thu hồi quyết định", { exact: true }),
    ).toBeVisible();
    await expect(
      holder.getByText("Hoạt động tài khoản đang tạm dừng.", {
        exact: false,
      }),
    ).toHaveCount(0);
    expect(await rpc(fixture.holder.token, "is_active")).toBe(true);
    expect(errors).toEqual([]);
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 844, height: 390 },
    ]) {
      await holder.setViewportSize(viewport);
      await expect
        .poll(() =>
          holder.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          ),
        )
        .toBe(false);
      await holder
        .getByText("Quy định và quyền khiếu nại", { exact: true })
        .scrollIntoViewIfNeeded();
      await holder.screenshot({
        path: `artifacts/accountability-${viewport.width}.png`,
      });
    }
  } finally {
    await Promise.allSettled([
      holderContext.close(),
      recipientContext.close(),
      adminContext.close(),
    ]);
  }
});

test("delivery retry, recipient notification and nonreceipt report without a code", async ({
  browser,
}) => {
  const fixture = await setup();
  const h = await browser.newContext(),
    r = await browser.newContext({ reducedMotion: "reduce" });
  const holder = await h.newPage(),
    recipient = await r.newPage();
  try {
    await login(holder, fixture.holder);
    await login(recipient, fixture.recipient);
    await holder.goto(`/claim/${fixture.claimId}`);
    await recipient.goto(`/claim/${fixture.claimId}`);
    await expect(
      recipient.getByRole("button", {
        name: "Xác nhận đã giao đồ",
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(
      recipient.getByRole("button", { name: "Tạo mã nhận đồ", exact: true }),
    ).toHaveCount(0);
    await expect(
      holder.getByRole("textbox", {
        name: "Mã bàn giao từ người nhận (6 số)",
        exact: true,
      }),
    ).toHaveCount(0);
    const endpoint = "**/rest/v1/rpc/complete_handover";
    await holder.route(endpoint, (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Lỗi kết nối demo, vui lòng thử lại.",
        }),
      }),
    );
    const confirm = holder.getByRole("button", {
      name: "Xác nhận đã giao đồ",
      exact: true,
    });
    await confirm.click();
    await expect(holder.getByRole("alert")).toContainText("Lỗi kết nối demo");
    await expect(confirm).toBeEnabled();
    await expect(
      recipient.getByRole("heading", {
        name: "Giao trả đã hoàn tất",
        exact: true,
      }),
    ).toHaveCount(0);
    await holder.unroute(endpoint);
    await confirm.click();
    await expect(
      holder.getByRole("heading", {
        name: "Giao trả đã hoàn tất",
        exact: true,
      }),
    ).toBeVisible();
    // The recipient does not confirm anything; completion and notification already exist.
    await recipient.goto("/notifications");
    const notice = recipient.getByTestId(/^notification-/).filter({
      has: recipient.getByRole("heading", {
        name: /Người giao đã xác nhận giao đồ/,
      }),
    });
    await expect(notice).toContainText("Nếu chưa nhận được đồ");
    await notice
      .getByRole("button", { name: "Xem cập nhật", exact: true })
      .click();
    await expect(recipient).toHaveURL(`/claim/${fixture.claimId}`);
    await expect(
      recipient.getByRole("heading", {
        name: "Giao trả đã hoàn tất",
        exact: true,
      }),
    ).toBeVisible();
    await recipient
      .getByRole("textbox", { name: "Nội dung tranh chấp", exact: true })
      .fill(
        "Người giao đã xác nhận nhưng tôi chưa nhận được đồ, đề nghị xem xét.",
      );
    await recipient
      .getByRole("button", {
        name: "Tôi chưa nhận được đồ / Báo cáo vấn đề",
        exact: true,
      })
      .click();
    await expect(
      recipient.getByRole("button", {
        name: "Mở hồ sơ và giải trình",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      recipient.getByRole("heading", {
        name: "Đang xem xét bàn giao",
        exact: true,
      }),
    ).toBeVisible();
    const summary = await rpc(fixture.holder.token, "my_accountability");
    expect(summary.sanctions).toHaveLength(0);
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 844, height: 390 },
    ]) {
      await recipient.setViewportSize(viewport);
      await expect
        .poll(() =>
          recipient.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          ),
        )
        .toBe(false);
      await recipient
        .getByRole("heading", { name: "Đang xem xét bàn giao", exact: true })
        .evaluate((element) => element.scrollIntoView({ block: "center" }));
      await recipient.screenshot({
        path: `artifacts/holder-delivery-${viewport.width}.png`,
      });
    }
  } finally {
    await h.close();
    await r.close();
  }
});

test("admin waits for both parties and closes without asserting delivery", async ({
  browser,
}) => {
  const fixture = await setup();
  await rpc(fixture.holder.token, "complete_handover", {
    p_claim_id: fixture.claimId,
  });
  const contexts = await Promise.all([
    browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext(),
    browser.newContext(),
  ]);
  try {
    const [admin, recipient, holder] = await Promise.all(
      contexts.map((context) => context.newPage()),
    );
    await Promise.all([
      signInAdmin(admin, demo.admin),
      login(recipient, fixture.recipient),
    ]);
    await recipient.goto(`/claim/${fixture.claimId}`);
    await recipient
      .getByRole("textbox", { name: "Nội dung tranh chấp", exact: true })
      .fill("Tôi chưa nhận được đồ và chưa thể xác nhận việc bàn giao.");
    await recipient
      .getByRole("button", {
        name: "Tôi chưa nhận được đồ / Báo cáo vấn đề",
        exact: true,
      })
      .click();
    const pending = recipient.getByRole("heading", {
      name: "Đang xem xét bàn giao",
      exact: true,
    });
    await expect(pending).toBeVisible();
    const summary = await rpc(fixture.recipient.token, "my_accountability");
    const caseId = summary.cases.find(
      (c: { claim_id: string }) => c.claim_id === fixture.claimId,
    ).id;
    await admin
      .getByRole("button", { name: "Xem tranh chấp bàn giao", exact: true })
      .click();
    await admin
      .getByTestId(`admin-queue-${caseId}`)
      .getByRole("button", { name: /^Xem hồ sơ:/ })
      .click();
    const record = admin.getByTestId(`case-${caseId}`);
    await expect(record.getByText(/Hạn giải trình:/)).toBeVisible();
    await expect(record.getByText(/Đã nhận 0\/2 giải trình/)).toBeVisible();
    const safeClose = record.getByRole("button", {
      name: "Đóng: chưa xác minh được",
      exact: true,
    });
    await safeClose.click();
    await record
      .getByRole("textbox", { name: "Căn cứ đã xác minh", exact: true })
      .fill(
        "Lịch sử ghi nhận người giao đã bấm xác nhận. Chưa xác minh việc nhận đồ.",
      );
    await record
      .getByRole("textbox", {
        name: "Lý do quyết định gửi cho hai bên",
        exact: true,
      })
      .fill("Đóng hồ sơ do chưa xác minh được việc người nhận đã nhận đồ.");
    const preview = record.getByRole("button", { name: "Xem lại quyết định" });
    await expect(preview).toBeDisabled();
    await Promise.all(
      [fixture.holder, fixture.recipient].map((party) =>
        rpc(party.token, "submit_case_statement", {
          p_case_id: caseId,
          p_body:
            "Tôi không có thêm thông tin để xác minh việc người nhận đã nhận đồ.",
        }),
      ),
    );
    await record
      .getByRole("button", { name: "Làm mới hồ sơ", exact: true })
      .click();
    await expect(preview).toBeEnabled();
    await preview.click();
    const consequence = record.getByText(/Tin vẫn đóng để tránh giao trùng/);
    await expect(consequence).toBeVisible();
    await consequence.scrollIntoViewIfNeeded();
    await expect
      .poll(() => admin.evaluate(() => document.documentElement.scrollWidth))
      .toBe(390);
    await admin.screenshot({ path: "artifacts/admin-handover-decision.png" });
    await record
      .getByRole("button", { name: "Lưu quyết định đã xem xét" })
      .click();
    await expect(
      record.getByText("Đã đóng hồ sơ. Chưa xác minh được bàn giao."),
    ).toBeVisible();
    await recipient.reload();
    await expect(
      recipient.getByRole("heading", {
        name: "Chưa xác minh được bàn giao",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      recipient.getByRole("heading", {
        name: "Giao trả đã hoàn tất",
        exact: true,
      }),
    ).toHaveCount(0);
    await recipient.goto(`/report/${fixture.found}`);
    await expect(
      recipient.getByText("Tin đã đóng", { exact: true }),
    ).toBeVisible();
    await expect(
      recipient.getByText("Đã giao trả", { exact: true }),
    ).toHaveCount(0);
    const found = await fetch(
      cfg.SUPABASE_URL + `/rest/v1/reports?select=title&id=eq.${fixture.found}`,
      {
        headers: {
          apikey: cfg.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${fixture.holder.token}`,
        },
      },
    );
    expect(found.ok).toBeTruthy();
    const [{ title }] = await found.json();
    await admin.getByRole("button", { name: "Mở mục quản trị" }).click();
    await admin.getByRole("button", { name: "Tin đăng", exact: true }).click();
    const moderatedPost = admin.getByTestId("admin-post-row").filter({
      has: admin.getByRole("link", {
        name: `Xem chi tiết: ${title}`,
        exact: true,
      }),
    });
    await expect(
      moderatedPost.getByText("Tin đã đóng", { exact: true }),
    ).toBeVisible();
    await expect(
      moderatedPost.getByText("Đã giao trả", { exact: true }),
    ).toHaveCount(0);
    await login(holder, fixture.holder);
    await holder
      .getByRole("button", { name: "Tin của tôi", exact: true })
      .click();
    const myPost = holder.getByTestId(`my-report-${fixture.found}`);
    await expect(myPost.getByRole("heading", { name: title })).toBeVisible();
    await expect(
      myPost.getByText("Tin đã đóng", { exact: true }),
    ).toBeVisible();
    await expect(
      myPost.getByText("Việc bàn giao chưa được xác minh.", { exact: true }),
    ).toBeVisible();
    await expect(myPost.getByText("Đã giao trả", { exact: true })).toHaveCount(
      0,
    );
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
