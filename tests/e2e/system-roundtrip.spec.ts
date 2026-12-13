import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { signInAdmin } from "./admin-sign-in";
import { randomBytes, randomUUID } from "node:crypto";

// Privileged setup is restricted to disposable local Auth identities.
// Every business transition below is performed through the browser UI.
const cfg = Object.fromEntries(
  fs
    .readFileSync(process.env.LOSTLINK_TEST_ENV || "services/ai/.env", "utf8")
    .split("\n")
    .filter((line) => line.includes("=") && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1)];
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
async function request(path: string, token: string, body?: unknown) {
  const response = await fetch(cfg.SUPABASE_URL + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      apikey: cfg.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(`Local acceptance request failed (${response.status})`);
  const bodyText = await response.text();
  return bodyText ? JSON.parse(bodyText) : null;
}
const rpc = (token: string, name: string, args: unknown = {}) =>
  request(`/rest/v1/rpc/${name}`, token, args);
async function identity(name: string): Promise<Identity> {
  const email = `roundtrip-${randomUUID()}@example.test`;
  const password = randomBytes(20).toString("hex");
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
  if (!response.ok) throw new Error("Cannot create local roundtrip identity");
  const { id } = await response.json();
  const login = await request(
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
async function publish(page: Page, kind: "LOST" | "FOUND", title: string) {
  await page.goto("/report/new");
  await page
    .getByRole("button", {
      name: kind === "FOUND" ? "Tôi nhặt được" : "Tôi mất đồ",
      exact: true,
    })
    .click();
  await page.getByRole("textbox", { name: "Tiêu đề", exact: true }).fill(title);
  await page
    .getByRole("textbox", { name: "Mô tả đồ vật", exact: true })
    .fill(
      "Ví màu nâu ở quầy tiếp nhận công cộng Đà Nẵng. Dữ liệu thử vòng hệ thống.",
    );
  await page.getByRole("button", { name: "Túi / ví", exact: true }).click();
  await page
    .getByRole("textbox", {
      name: "Khu vực (không cần địa chỉ nhà)",
      exact: true,
    })
    .fill("Đà Nẵng");
  await page.getByRole("button", { name: "Lưu tin", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  return page.url().split("/").pop()!;
}
async function send(
  sender: Page,
  receiver: Page,
  message: string,
  name: string,
) {
  await sender
    .getByRole("textbox", { name: "Tin nhắn", exact: true })
    .fill(message);
  await sender
    .getByRole("button", { name: "Gửi tin nhắn", exact: true })
    .click();
  await expect(receiver.getByText(message, { exact: true })).toBeVisible();
  await expect(receiver.getByText(name, { exact: true }).first()).toBeVisible();
  await expect(
    sender.getByText(`${name} (bạn)`, { exact: true }).first(),
  ).toBeVisible();
  await expect(receiver.getByText("Bên còn lại", { exact: false })).toHaveCount(
    0,
  );
}
async function acceptMeeting(holder: Page, recipient: Page, place: string) {
  await holder
    .getByRole("button", { name: "Đề xuất lịch nhận đồ", exact: true })
    .click();
  await holder
    .getByRole("textbox", { name: "Địa điểm hẹn", exact: true })
    .fill(place);
  const tomorrow = new Date(Date.now() + 86400000);
  await holder
    .getByRole("textbox", { name: "Lịch hẹn · ngày", exact: true })
    .fill(
      `${String(tomorrow.getDate()).padStart(2, "0")}/${String(tomorrow.getMonth() + 1).padStart(2, "0")}/${tomorrow.getFullYear()}`,
    );
  await holder
    .getByRole("textbox", { name: "Lịch hẹn · giờ", exact: true })
    .fill("15:00");
  await holder
    .getByRole("button", { name: "Gửi đề xuất lịch hẹn", exact: true })
    .click();
  await expect(
    recipient.getByTestId("meeting-card").getByText(place),
  ).toBeVisible();
  await recipient
    .getByRole("button", { name: "Đồng ý lịch hẹn", exact: true })
    .click();
  await expect(
    holder
      .getByTestId("meeting-card")
      .getByRole("heading", { name: "Lịch hẹn đã xác nhận", exact: true }),
  ).toBeVisible();
}
async function statement(page: Page, caseId: string, body: string) {
  const record = page.getByTestId(`case-${caseId}`);
  await record
    .getByRole("button", { name: "Mở hồ sơ và giải trình", exact: true })
    .click();
  await record
    .getByRole("textbox", {
      name: "Giải trình của bạn (10–2000 ký tự)",
      exact: true,
    })
    .fill(body);
  await record
    .getByRole("button", { name: "Gửi / cập nhật giải trình", exact: true })
    .click();
  await expect(
    record.getByText("Đã lưu giải trình của bạn.", { exact: true }),
  ).toBeVisible();
}

test("one claim: publish, chat, deliver, dispute, reviewed sanction, appeal, revoke and redeliver", async ({
  browser,
}) => {
  const tag = randomUUID().slice(0, 8);
  const holderUser = await identity(`Minh ${tag}`);
  const recipientUser = await identity(`An ${tag}`);
  const holderContext = await browser.newContext({ reducedMotion: "reduce" });
  const recipientContext = await browser.newContext({
    reducedMotion: "reduce",
  });
  const adminContext = await browser.newContext({ reducedMotion: "reduce" });
  const holder = await holderContext.newPage();
  const recipient = await recipientContext.newPage();
  const admin = await adminContext.newPage();
  const errors: string[] = [];
  for (const page of [holder, recipient, admin])
    page.on("pageerror", (error) => errors.push(error.message));
  let lostId: string, foundId: string, claimId: string, caseId: string;
  let firstMeetingId: string, firstDeliveredAt: string;
  const evidence = `Đặc điểm sở hữu chỉ hai bên được xem ${tag}.`;
  const recipientStatement =
    "Tôi đã đến quầy nhưng chưa nhận được ví. Xin kiểm tra lại việc bàn giao.";
  const holderStatement =
    "Tôi đã bấm giao nhầm khi chưa đưa ví, đề nghị mở lại yêu cầu để giao đúng.";
  const revocation =
    "Đã xem thông tin bổ sung, thu hồi đình chỉ để hai bên tiếp tục giao lại trong bản thử.";
  const claimState = () =>
    request(
      `/rest/v1/claims?id=eq.${claimId}&select=id,report_id,lost_report_id,status`,
      recipientUser.token,
    );
  const inventory = () =>
    request(
      `/rest/v1/reports?id=in.(${lostId},${foundId})&select=id,status&order=id`,
      recipientUser.token,
    );
  const caseRecord = () =>
    rpc(recipientUser.token, "case_record", { p_case_id: caseId });
  async function expectInventory(status: string) {
    await expect
      .poll(async () =>
        (await inventory()).map((r: { status: string }) => r.status),
      )
      .toEqual([status, status]);
  }
  try {
    await test.step("Publish and link both reports using private ownership evidence", async () => {
      await login(holder, holderUser);
      await login(recipient, recipientUser);
      await signInAdmin(admin, demo.admin);
      const lostTitle = `Ví thất lạc vòng hệ thống ${tag}`;
      lostId = await publish(recipient, "LOST", lostTitle);
      foundId = await publish(
        holder,
        "FOUND",
        `Ví nhặt được vòng hệ thống ${tag}`,
      );
      await recipient.goto(`/report/${foundId}`);
      await recipient
        .getByRole("textbox", { name: "Bằng chứng sở hữu riêng", exact: true })
        .fill(evidence);
      await recipient
        .getByRole("button", { name: lostTitle, exact: true })
        .click();
      await recipient
        .getByRole("button", { name: "Gửi yêu cầu nhận đồ", exact: true })
        .click();
      await expect(
        recipient.getByRole("heading", {
          name: "Bằng chứng riêng",
          exact: true,
        }),
      ).toBeVisible();
      claimId = recipient.url().split("/").pop()!;
      await holder.goto(`/claim/${claimId}`);
      await expect(holder.getByText(evidence, { exact: true })).toBeVisible();
      await holder
        .getByRole("button", { name: "Chấp thuận", exact: true })
        .click();
      await expect(
        holder.getByRole("textbox", { name: "Tin nhắn", exact: true }),
      ).toBeVisible();
      await recipient
        .getByRole("button", { name: "Làm mới trạng thái", exact: true })
        .click();
      expect(await claimState()).toEqual([
        {
          id: claimId,
          report_id: foundId,
          lost_report_id: lostId,
          status: "approved",
        },
      ]);
    });

    await test.step("Named two-way chat, accepted appointment and immediate holder completion", async () => {
      await send(
        recipient,
        holder,
        "Mình xin nhận lại ví ở quầy tiếp nhận nhé.",
        recipientUser.name,
      );
      await send(
        holder,
        recipient,
        "Mình sẽ mang ví đến quầy theo lịch đã hẹn.",
        holderUser.name,
      );
      await acceptMeeting(holder, recipient, `Quầy tiếp nhận Đà Nẵng ${tag}`);
      const [meeting] = await request(
        `/rest/v1/meetings?claim_id=eq.${claimId}&select=id,status`,
        recipientUser.token,
      );
      expect(meeting.status).toBe("accepted");
      firstMeetingId = meeting.id;
      await expect(
        recipient.getByText("Người giao sẽ xác nhận sau khi đưa đồ.", {
          exact: false,
        }),
      ).toBeVisible();
      await expect(
        recipient.getByRole("button", {
          name: "Xác nhận đã giao đồ",
          exact: true,
        }),
      ).toHaveCount(0);
      await holder
        .getByRole("button", { name: "Xác nhận đã giao đồ", exact: true })
        .click();
      await expect(
        holder.getByRole("heading", {
          name: "Giao trả đã hoàn tất",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        recipient.getByRole("heading", {
          name: "Giao trả đã hoàn tất",
          exact: true,
        }),
      ).toBeVisible();
      await expectInventory("returned");
      const handover = await rpc(recipientUser.token, "handover_status", {
        p_claim_id: claimId,
      });
      expect(handover.meeting_id).toBe(firstMeetingId);
      expect(handover.delivered_at).toBeTruthy();
      firstDeliveredAt = handover.delivered_at;
    });

    await test.step("Notification links to this claim; nonreceipt alone changes no sanction or inventory", async () => {
      await recipient.goto("/notifications");
      const notification = recipient.getByTestId(/^notification-/).filter({
        has: recipient.getByRole("heading", {
          name: /Người giao đã xác nhận giao đồ/,
        }),
      });
      await notification
        .getByRole("button", { name: "Xem cập nhật", exact: true })
        .click();
      await expect(recipient).toHaveURL(new RegExp(`/claim/${claimId}$`));
      await recipient
        .getByRole("textbox", { name: "Nội dung tranh chấp", exact: true })
        .fill(
          "Tôi chưa nhận được ví nhưng đã nhận thông báo người giao xác nhận giao đồ.",
        );
      await recipient
        .getByRole("button", {
          name: "Tôi chưa nhận được đồ / Báo cáo vấn đề",
          exact: true,
        })
        .click();
      await expect
        .poll(
          async () =>
            (await rpc(recipientUser.token, "my_accountability")).cases.length,
        )
        .toBe(1);
      const summary = await rpc(recipientUser.token, "my_accountability");
      caseId = summary.cases[0].id;
      expect(summary.cases[0].claim_id).toBe(claimId);
      const holderSummary = await rpc(holderUser.token, "my_accountability");
      expect(holderSummary.sanctions).toHaveLength(0);
      expect(holderSummary.suspended).toBe(false);
      expect((await claimState())[0].status).toBe("completed");
      await expectInventory("returned");
      await statement(recipient, caseId, recipientStatement);
      await holder
        .getByRole("button", { name: "Làm mới trạng thái", exact: true })
        .click();
      await statement(holder, caseId, holderStatement);
    });

    await test.step("Admin reviews both statements and safe events, then reopens with a reviewed suspension", async () => {
      await admin.goto("/admin");
      await admin
        .getByRole("button", { name: "Xem tranh chấp bàn giao", exact: true })
        .click();
      await admin
        .getByTestId(`admin-queue-${caseId}`)
        .getByRole("button", { name: /^Xem hồ sơ:/ })
        .click();
      const record = admin.getByTestId(`case-${caseId}`);
      await expect(
        record.getByText(recipientStatement, { exact: false }),
      ).toBeVisible();
      await expect(
        record.getByText(holderStatement, { exact: false }),
      ).toBeVisible();
      await expect(
        record.getByText("Người giao đã xác nhận giao đồ", { exact: false }),
      ).toBeVisible();
      await expect(admin.getByText(evidence, { exact: true })).toHaveCount(0);
      await expect(
        admin.getByText("Mình xin nhận lại ví ở quầy tiếp nhận nhé.", {
          exact: true,
        }),
      ).toHaveCount(0);
      await record
        .getByRole("textbox", { name: "Căn cứ đã xác minh", exact: true })
        .fill(
          "Đã đọc hai giải trình và đối chiếu lịch hẹn, người giao thừa nhận bấm nhầm. Hồ sơ thử vòng hệ thống.",
        );
      await record
        .getByRole("textbox", {
          name: "Lý do quyết định gửi cho hai bên",
          exact: true,
        })
        .fill(
          "Mở lại yêu cầu và đình chỉ demo để kiểm thử quyền khiếu nại; hai bên sẽ giao lại sau xét lại.",
        );
      await record
        .getByRole("button", { name: "Mở lại yêu cầu", exact: true })
        .click();
      await record
        .getByRole("button", { name: "Đình chỉ hoạt động 7 ngày", exact: true })
        .click();
      await record
        .getByRole("button", { name: `Xử lý: ${holderUser.name}`, exact: true })
        .click();
      await expect(
        record.getByRole("button", { name: "Xem lại quyết định", exact: true }),
      ).toBeDisabled();
      await record
        .getByRole("button", {
          name: "Xác nhận đã cho cả hai bên cơ hội giải trình",
          exact: true,
        })
        .click();
      await record
        .getByRole("button", { name: "Xem lại quyết định", exact: true })
        .click();
      await expect(
        record.getByText(
          "Hai bên sẽ hẹn lại. Xác nhận giao đồ cũ không còn hiệu lực.",
          { exact: false },
        ),
      ).toBeVisible();
      await record
        .getByRole("button", { name: "Lưu quyết định đã xem xét", exact: true })
        .click();
      await expect
        .poll(
          async () =>
            (await rpc(holderUser.token, "my_accountability")).suspended,
        )
        .toBe(true);
      await expectInventory("open");
      expect((await claimState())[0].status).toBe("approved");
      expect(
        await rpc(recipientUser.token, "handover_status", {
          p_claim_id: claimId,
        }),
      ).toBeNull();
      const reviewed = await caseRecord();
      expect(reviewed.case).toMatchObject({
        resolved: true,
        resolution: "reopen",
      });
      expect(reviewed.meetings).toHaveLength(1);
      expect(reviewed.meetings[0].status).toBe("cancelled");
      expect(
        reviewed.events.filter(
          (e: { event: string }) => e.event === "delivery_confirmed",
        ),
      ).toEqual([
        expect.objectContaining({
          actor_id: holderUser.id,
          created_at: firstDeliveredAt,
        }),
      ]);
      expect(reviewed.sanction).toMatchObject({
        user_id: holderUser.id,
        action: "suspension",
        revoked_at: null,
      });
    });

    await test.step("Suspended holder appeals from Account; admin revokes and access returns", async () => {
      await holder.goto("/account");
      await expect(
        holder.getByText("Hoạt động tài khoản đang tạm dừng.", {
          exact: false,
        }),
      ).toBeVisible();
      await holder
        .getByRole("textbox", {
          name: "Lý do khiếu nại quyết định",
          exact: true,
        })
        .fill(
          "Đề nghị xét thông tin mới và thu hồi đình chỉ demo để tôi giao lại ví theo lịch mới.",
        );
      await holder
        .getByRole("button", { name: "Gửi khiếu nại quyết định", exact: true })
        .click();
      await expect(
        holder.getByText("Đang chờ xét khiếu nại", { exact: true }),
      ).toBeVisible();
      await admin
        .getByRole("button", { name: "Chế tài và khiếu nại", exact: true })
        .click();
      await admin
        .getByRole("button", { name: "Khiếu nại chờ xét", exact: true })
        .click();
      const sanction = admin.getByTestId(`case-${caseId}`).locator("..");
      await expect(
        sanction.getByText("Khiếu nại: Đề nghị xét thông tin mới", {
          exact: false,
        }),
      ).toBeVisible();
      await sanction
        .getByRole("textbox", {
          name: "Lý do xét lại hoặc thu hồi quyết định",
          exact: true,
        })
        .fill(revocation);
      await sanction
        .getByRole("button", { name: "Chọn thu hồi quyết định", exact: true })
        .click();
      await sanction
        .getByRole("button", { name: "Xác nhận kết quả xét lại", exact: true })
        .click();
      await expect(
        admin.getByRole("status").filter({ hasText: /Đã lưu kết quả xét lại/ }),
      ).toBeVisible();
      await expect(sanction).toHaveCount(0);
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
      expect(await rpc(holderUser.token, "is_active")).toBe(true);
    });

    await test.step("Same claim resumes chat, needs a fresh accepted meeting and completes both reports again", async () => {
      await holder.goto(`/claim/${claimId}`);
      await recipient.goto(`/claim/${claimId}`);
      await expect(
        holder
          .getByTestId("meeting-card")
          .getByRole("heading", { name: /Đã hủy/ }),
      ).toBeVisible();
      await expect(
        holder.getByRole("button", {
          name: "Xác nhận đã giao đồ",
          exact: true,
        }),
      ).toHaveCount(0);
      await send(
        holder,
        recipient,
        "Mình hẹn lại để đưa ví cho bạn đúng lần này nhé.",
        holderUser.name,
      );
      await send(
        recipient,
        holder,
        "Được, mình sẽ đến theo lịch mới để nhận lại ví.",
        recipientUser.name,
      );
      await acceptMeeting(holder, recipient, `Quầy giao lại Đà Nẵng ${tag}`);
      await holder
        .getByRole("button", { name: "Xác nhận đã giao đồ", exact: true })
        .click();
      await expect(
        holder.getByRole("heading", {
          name: "Giao trả đã hoàn tất",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        recipient.getByRole("heading", {
          name: "Giao trả đã hoàn tất",
          exact: true,
        }),
      ).toBeVisible();
      expect(await claimState()).toEqual([
        {
          id: claimId,
          report_id: foundId,
          lost_report_id: lostId,
          status: "completed",
        },
      ]);
      await expectInventory("returned");
      const finalHandover = await rpc(recipientUser.token, "handover_status", {
        p_claim_id: claimId,
      });
      expect(finalHandover.meeting_id).not.toBe(firstMeetingId);
      expect(Date.parse(finalHandover.delivered_at)).toBeGreaterThan(
        Date.parse(firstDeliveredAt),
      );
      const final = await caseRecord();
      expect(
        final.meetings.map((m: { status: string }) => m.status).sort(),
      ).toEqual(["accepted", "cancelled"]);
      expect(
        final.events.filter(
          (e: { event: string }) => e.event === "delivery_confirmed",
        ),
      ).toEqual([
        expect.objectContaining({
          actor_id: holderUser.id,
          created_at: firstDeliveredAt,
        }),
        expect.objectContaining({
          actor_id: holderUser.id,
          created_at: finalHandover.delivered_at,
        }),
      ]);
      expect(final.sanction).toMatchObject({
        appeal_status: "revoked",
        appeal_response: revocation,
      });
      expect(final.sanction.revoked_at).toBeTruthy();
      const summary = await rpc(holderUser.token, "my_accountability");
      expect(summary.suspended).toBe(false);
      expect(
        summary.sanctions.every((s: { effective: boolean }) => !s.effective),
      ).toBe(true);
      for (const [page, reportId] of [
        [holder, foundId],
        [recipient, lostId],
      ] as const) {
        await page.goto(`/report/${reportId}`);
        await expect(
          page.getByText("Đã giao trả", { exact: true }),
        ).toBeVisible();
      }
      await recipient.screenshot({
        path: "artifacts/system-roundtrip-completed.png",
      });
      fs.writeFileSync(
        "artifacts/system-roundtrip-evidence.json",
        JSON.stringify(
          {
            claimId,
            foundId,
            lostId,
            caseId,
            firstMeetingId,
            finalMeetingId: finalHandover.meeting_id,
            deliveryEvents: final.events,
            finalClaimStatus: "completed",
            finalReportStatuses: ["returned", "returned"],
            sanctionStatus: "revoked",
            active: !summary.suspended,
          },
          null,
          2,
        ),
      );
      expect(errors).toEqual([]);
    });
  } finally {
    await Promise.allSettled([
      holderContext.close(),
      recipientContext.close(),
      adminContext.close(),
    ]);
  }
});
