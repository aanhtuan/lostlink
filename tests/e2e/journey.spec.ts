import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
const users = JSON.parse(fs.readFileSync("artifacts/local-demo.json", "utf8"));
async function login(page: Page, role: string) {
  await page.goto("/auth");
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(users[role].email);
  await page
    .getByRole("textbox", { name: "Mật khẩu (ít nhất 8 ký tự)", exact: true })
    .fill(users[role].password);
  await page
    .getByRole("button", { name: "Đăng nhập", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "Đăng tin", exact: true }),
  ).toBeVisible();
}
async function publish(page: Page, kind: string, title: string) {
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
    .fill("Ví màu nâu ở khu vực trường học TP.HCM, tin thử nghiệm tự động.");
  await page.getByRole("button", { name: "Túi / ví", exact: true }).click();
  await page.getByRole("button", { name: "Lưu tin", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  return page.url().split("/").pop()!;
}

test("two users complete private claim, chat, meeting and two-party return; outsider denied", async ({
  browser,
}) => {
  const owner = await browser.newContext({
      recordVideo: {
        dir: "artifacts/videos",
        size: { width: 1280, height: 720 },
      },
    }),
    claimant = await browser.newContext({ reducedMotion: "reduce" }),
    outsider = await browser.newContext();
  const p = await owner.newPage(),
    q = await claimant.newPage(),
    r = await outsider.newPage();
  const errors: string[] = [];
  for (const page of [p, q, r])
    page.on("pageerror", (e) => errors.push(e.message));
  await login(p, "owner");
  await login(q, "claimant");
  await login(r, "outsider");
  const stamp = Date.now();
  const lost = await publish(q, "LOST", `Ví thất lạc ${stamp}`);
  const found = await publish(p, "FOUND", `Ví nhặt được ${stamp}`);
  await q.goto(`/report/${found}`);
  await q
    .getByRole("textbox", { name: "Bằng chứng sở hữu riêng", exact: true })
    .fill("Bên trong ví có tờ giấy ghi mã thử nghiệm LostLink 1486.");
  await q
    .getByRole("button", { name: `Ví thất lạc ${stamp}`, exact: true })
    .click();
  await q
    .getByRole("button", { name: "Gửi yêu cầu nhận đồ", exact: true })
    .click();
  await expect(
    q.getByRole("heading", { name: "Bằng chứng riêng", exact: true }),
  ).toBeVisible();
  const claim = q.url().split("/").pop()!;
  await r.goto(`/claim/${claim}`);
  await expect(
    r.getByText("Bên trong ví có tờ giấy ghi mã thử nghiệm LostLink 1486.", {
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    r.getByRole("button", { name: "Chấp thuận", exact: true }),
  ).toHaveCount(0);
  await p.goto(`/claim/${claim}`);
  await p.getByRole("button", { name: "Chấp thuận", exact: true }).click();
  await expect(
    p.getByRole("textbox", { name: "Tin nhắn", exact: true }),
  ).toBeVisible();
  await q
    .getByRole("button", { name: "Làm mới trạng thái", exact: true })
    .click();
  await q
    .getByRole("textbox", { name: "Tin nhắn", exact: true })
    .fill("Mình sẽ đến quầy lễ tân để nhận lại, cảm ơn bạn.");
  await q.getByRole("button", { name: "Gửi tin nhắn", exact: true }).click();
  await expect(
    p.getByText("Mình sẽ đến quầy lễ tân để nhận lại, cảm ơn bạn.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(p.getByText("An", { exact: true })).toBeVisible();
  await expect(q.getByText("An (bạn)", { exact: true })).toBeVisible();
  await expect(p.getByText("Bên còn lại", { exact: false })).toHaveCount(0);
  const reply = "Chào An, mình là Minh. Mình sẽ giữ ví giúp bạn nhé.";
  await p.getByRole("textbox", { name: "Tin nhắn", exact: true }).fill(reply);
  await p.getByRole("button", { name: "Gửi tin nhắn", exact: true }).click();
  await expect(q.getByText(reply, { exact: true })).toBeVisible();
  await expect(q.getByText("Minh", { exact: true })).toBeVisible();
  await expect(p.getByText("Minh (bạn)", { exact: true })).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Tôi đã giao / nhận đồ", exact: true }),
  ).toBeDisabled();
  await expect(
    p.getByRole("textbox", { name: "Địa điểm hẹn", exact: true }),
  ).toHaveCount(0);
  await p
    .getByRole("button", { name: "Đề xuất lịch nhận đồ", exact: true })
    .click();
  await p
    .getByRole("textbox", { name: "Địa điểm hẹn", exact: true })
    .fill("Quầy lễ tân trường học");
  const tomorrow = new Date(Date.now() + 86400000);
  await p
    .getByRole("textbox", { name: "Lịch hẹn · ngày", exact: true })
    .fill(
      `${String(tomorrow.getDate()).padStart(2, "0")}/${String(tomorrow.getMonth() + 1).padStart(2, "0")}/${tomorrow.getFullYear()}`,
    );
  await p
    .getByRole("textbox", { name: "Lịch hẹn · giờ", exact: true })
    .fill("15:00");
  // A failed submission must retain the draft for an idempotent retry.
  await p.route(
    "**/rest/v1/rpc/propose_meeting",
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "Mạng demo tạm gián đoạn" }),
      }),
    { times: 1 },
  );
  await p
    .getByRole("button", { name: "Gửi đề xuất lịch hẹn", exact: true })
    .click();
  const form = p.getByTestId("meeting-form");
  await expect(
    form.getByText("Mạng demo tạm gián đoạn", { exact: true }),
  ).toBeVisible();
  await expect(
    form.getByRole("textbox", { name: "Địa điểm hẹn", exact: true }),
  ).toHaveValue("Quầy lễ tân trường học");
  await expect(
    form.getByRole("textbox", { name: "Lịch hẹn · giờ", exact: true }),
  ).toHaveValue("15:00");
  await p
    .getByRole("button", { name: "Gửi đề xuất lịch hẹn", exact: true })
    .click();
  await expect(form).toHaveCount(0);
  const chat = p
    .getByRole("heading", { name: "Trò chuyện", exact: true })
    .locator("..");
  await expect(chat.getByTestId("meeting-card")).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Đồng ý lịch hẹn", exact: true }),
  ).toHaveCount(0);
  await expect(
    q.getByTestId("meeting-card").getByText("Minh đề xuất", { exact: true }),
  ).toBeVisible();
  // The other participant can propose a replacement from that same chat card.
  await q
    .getByRole("button", { name: "Đề xuất lại lịch hẹn", exact: true })
    .click();
  await expect(
    q.getByRole("textbox", { name: "Địa điểm hẹn", exact: true }),
  ).toHaveValue("Quầy lễ tân trường học");
  await q
    .getByRole("textbox", { name: "Địa điểm hẹn", exact: true })
    .fill("Quầy lễ tân thư viện");
  await q
    .getByRole("textbox", { name: "Lịch hẹn · giờ", exact: true })
    .fill("16:30");
  await q
    .getByRole("button", { name: "Gửi đề xuất lịch hẹn", exact: true })
    .click();
  await expect(
    p
      .getByTestId("meeting-card")
      .getByText("Quầy lễ tân thư viện", { exact: true }),
  ).toBeVisible();
  await expect(
    p.getByTestId("meeting-card").getByText("An đề xuất", { exact: true }),
  ).toBeVisible();
  await expect(
    q.getByRole("button", { name: "Đồng ý lịch hẹn", exact: true }),
  ).toHaveCount(0);
  await p.getByRole("button", { name: "Đồng ý lịch hẹn", exact: true }).click();
  await expect(
    q.getByTestId("meeting-card").getByText("Đã đồng ý", { exact: true }),
  ).toBeVisible();
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 844, height: 390 },
  ]) {
    await q.setViewportSize(viewport);
    // useWindowDimensions updates after the browser resize event.
    await expect
      .poll(() =>
        q.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        ),
      )
      .toBe(false);
    await q.getByTestId("meeting-card").scrollIntoViewIfNeeded();
    await q.screenshot({
      path: `artifacts/chat-meeting-${viewport.width}.png`,
    });
  }
  await q.setViewportSize({ width: 1280, height: 720 });
  await q.getByRole("button", { name: "Hủy lịch hẹn", exact: true }).click();
  await expect(
    p.getByTestId("meeting-card").getByText("Đã hủy", { exact: true }),
  ).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Tôi đã giao / nhận đồ", exact: true }),
  ).toBeDisabled();
  await p
    .getByRole("button", { name: "Đề xuất lịch nhận đồ", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Gửi đề xuất lịch hẹn", exact: true })
    .click();
  await expect(
    q.getByTestId("meeting-card").getByText("Chờ đồng ý", { exact: true }),
  ).toBeVisible();
  await q.getByRole("button", { name: "Đồng ý lịch hẹn", exact: true }).click();
  await q
    .getByRole("button", { name: "Tôi đã giao / nhận đồ", exact: true })
    .click();
  await expect(
    q.getByText("1/2 bên đã xác nhận.", { exact: false }),
  ).toBeVisible();
  await p
    .getByRole("button", { name: "Làm mới trạng thái", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Tôi đã giao / nhận đồ", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Đồ vật đã trở về ✓", exact: true }),
  ).toBeVisible();
  await q
    .getByRole("button", { name: "Làm mới trạng thái", exact: true })
    .click();
  await expect(
    q.getByRole("heading", { name: "Đồ vật đã trở về ✓", exact: true }),
  ).toBeVisible();
  await p.screenshot({ path: "artifacts/return-complete.png", fullPage: true });
  await q.goto(`/report/${lost}`);
  await expect(q.getByText("Đã giao trả", { exact: true })).toBeVisible();
  await r.goto("/admin");
  await expect(
    r.getByText("Tài khoản của bạn không có quyền quản trị", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  const video = p.video();
  await owner.close();
  if (video) await video.saveAs("artifacts/lostlink-web-demo.webm");
  await claimant.close();
  await outsider.close();
});

test("refresh restores session, filters work and mobile viewport stays usable", async ({
  page,
}) => {
  await login(page, "claimant");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Đăng tin", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Bạn đang tìm gì?", exact: true })
    .fill("Ví");
  await page.getByRole("button", { name: "Tìm từ khóa", exact: true }).click();
  await expect(
    page.getByText("Kết quả từ khóa và bộ lọc", { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Đăng tin", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "artifacts/mobile-web.png", fullPage: true });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
});

test("Web photo upload retries without duplicating report; edit and archive work", async ({
  page,
}) => {
  await login(page, "owner");
  await page.goto("/report/new");
  const title = `Ảnh thử nghiệm ${Date.now()}`;
  await page.getByRole("textbox", { name: "Tiêu đề", exact: true }).fill(title);
  await page
    .getByRole("textbox", { name: "Mô tả đồ vật", exact: true })
    .fill("Ví màu nâu, tin thử nghiệm ảnh và mạng chập chờn.");
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Chọn ảnh (tối đa 3)", exact: true })
    .click();
  await (await chooser).setFiles("tests/fixtures/item.png");
  await expect(
    page.getByRole("button", { name: "Bỏ ảnh", exact: true }),
  ).toBeVisible();
  await page.route("**/media", (route) => route.abort("failed"), { times: 1 });
  await page.getByRole("button", { name: "Lưu tin", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Thử tải tiếp ảnh", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Thử tải tiếp ảnh", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Ảnh đồ vật riêng tư", exact: true }),
  ).toHaveCount(1);
  // Hold the initial edit response: typing must wait until existing values load.
  let releaseEdit!: () => void;
  const editResponseReady = new Promise<void>((resolve) => {
    releaseEdit = resolve;
  });
  await page.route(
    "**/rest/v1/reports?**",
    async (route) => {
      await editResponseReady;
      await route.continue();
    },
    { times: 1 },
  );
  await page.getByRole("button", { name: "Sửa tin", exact: true }).click();
  await expect(
    page.getByText("Đang tải tin để chỉnh sửa…", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Tiêu đề", exact: true }),
  ).toHaveCount(0);
  releaseEdit();
  await page
    .getByRole("textbox", { name: "Tiêu đề", exact: true })
    .fill(title + " đã sửa");
  await page.getByRole("button", { name: "Lưu tin", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: title + " đã sửa", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Lưu trữ tin", exact: true }).click();
  await expect(page.getByText("Đã lưu trữ", { exact: true })).toBeVisible();
});

test("AI outage leaves keyword discovery usable", async ({ page }) => {
  await login(page, "claimant");
  await page
    .getByRole("textbox", { name: "Bạn đang tìm gì?", exact: true })
    .fill("Ví");
  await page.route("**/search", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        detail: "AI tạm ngừng; bạn vẫn có thể tìm bằng từ khóa và bộ lọc",
      }),
    }),
  );
  await page.getByRole("button", { name: "Tìm bằng AI", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("AI tạm ngừng");
  await page.getByRole("button", { name: "Tìm từ khóa", exact: true }).click();
  await expect(
    page.getByText("Kết quả từ khóa và bộ lọc", { exact: true }),
  ).toBeVisible();
});
