import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { readDisposableStack } from "./disposable-stack";
const users = JSON.parse(
  fs.readFileSync(
    process.env.LOSTLINK_TEST_ACCOUNTS || "artifacts/local-demo.json",
    "utf8",
  ),
);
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

test("two users complete private claim, chat, meeting and holder-confirmed return; outsider denied", async ({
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
  await expect(
    p.getByRole("heading", { name: "An", exact: true }),
  ).toBeVisible();
  await expect(q.getByText("An (bạn)", { exact: true })).toBeVisible();
  await expect(p.getByText("Bên còn lại", { exact: false })).toHaveCount(0);
  const reply = "Chào An, mình là Minh. Mình sẽ giữ ví giúp bạn nhé.";
  await p.getByRole("textbox", { name: "Tin nhắn", exact: true }).fill(reply);
  await p.getByRole("button", { name: "Gửi tin nhắn", exact: true }).click();
  await expect(q.getByText(reply, { exact: true })).toBeVisible();
  await expect(
    q.getByRole("heading", { name: "Minh", exact: true }),
  ).toBeVisible();
  await expect(p.getByText("Minh (bạn)", { exact: true })).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Xác nhận đã giao đồ", exact: true }),
  ).toHaveCount(0);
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
  await expect(p.getByTestId("meeting-card")).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Đồng ý lịch hẹn", exact: true }),
  ).toHaveCount(0);
  await expect(
    q.getByTestId("meeting-card").getByText(/Minh đề xuất/),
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
    p.getByTestId("meeting-card").getByText(/Quầy lễ tân thư viện/),
  ).toBeVisible();
  await expect(
    p.getByTestId("meeting-card").getByText(/An đề xuất/),
  ).toBeVisible();
  await expect(
    q.getByRole("button", { name: "Đồng ý lịch hẹn", exact: true }),
  ).toHaveCount(0);
  await p.getByRole("button", { name: "Đồng ý lịch hẹn", exact: true }).click();
  await expect(
    q
      .getByTestId("meeting-card")
      .getByRole("heading", { name: "Lịch hẹn đã xác nhận", exact: true }),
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
    p.getByTestId("meeting-card").getByRole("heading", { name: /Đã hủy/ }),
  ).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Xác nhận đã giao đồ", exact: true }),
  ).toHaveCount(0);
  await p
    .getByRole("button", { name: "Đề xuất lịch nhận đồ", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Gửi đề xuất lịch hẹn", exact: true })
    .click();
  await expect(
    q.getByTestId("meeting-card").getByRole("heading", { name: /Chờ đồng ý/ }),
  ).toBeVisible();
  await q.getByRole("button", { name: "Đồng ý lịch hẹn", exact: true }).click();
  await p
    .getByRole("button", { name: "Xác nhận đã giao đồ", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Giao trả đã hoàn tất", exact: true }),
  ).toBeVisible();
  await q
    .getByRole("button", { name: "Làm mới trạng thái", exact: true })
    .click();
  await expect(
    q.getByRole("heading", { name: "Giao trả đã hoàn tất", exact: true }),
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
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Đăng tin", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Bạn đang tìm gì?", exact: true })
    .fill("Ví");
  await page.getByRole("button", { name: "Tìm từ khóa", exact: true }).click();
  await expect(page.getByText(/Kết quả từ khóa và bộ lọc/)).toBeVisible();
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
  await allowOrdinaryPhotoReview(page);
  await selectDraftPhoto(page);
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
  const takeDown = page.getByRole("button", { name: "Gỡ tin", exact: true });
  const confirmTakeDown = page.getByRole("button", {
    name: "Xác nhận gỡ tin",
    exact: true,
  });
  await takeDown.click();
  await expect(takeDown).toHaveAttribute("aria-expanded", "true");
  await expect(confirmTakeDown).toBeVisible();
  await page.getByRole("button", { name: "Giữ tin", exact: true }).click();
  await expect(confirmTakeDown).toHaveCount(0);
  await expect(page.getByText("Đã lưu trữ", { exact: true })).toHaveCount(0);
  await takeDown.click();
  await confirmTakeDown.click();
  await expect(page.getByText("Đã lưu trữ", { exact: true })).toBeVisible();
  await expect(takeDown).toHaveCount(0);
  await page.goto("/");
  const archivedTitle = page.getByRole("heading", {
    name: title + " đã sửa",
    exact: true,
  });
  await expect(page.getByText(/Kết quả từ khóa và bộ lọc/)).toBeVisible();
  await expect(archivedTitle).toHaveCount(0);
  await page.getByRole("button", { name: "Tin của tôi", exact: true }).click();
  await expect(archivedTitle).toBeVisible();
});

test("only the author can permanently delete a lost post", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(
    !process.env.LOSTLINK_CONNECTION_STATUS,
    "Permanent deletion is verified on a disposable stack.",
  );
  readDisposableStack(baseURL);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "owner");
  const title = `Ví đăng nhầm ${Date.now()}`;
  await publish(page, "LOST", title);
  const reportURL = page.url();

  const outsider = await browser.newPage();
  try {
    await login(outsider, "outsider");
    await outsider.goto(reportURL);
    await expect(
      outsider.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      outsider.getByRole("button", { name: "Xóa tin", exact: true }),
    ).toHaveCount(0);

    const deletePost = page.getByRole("button", {
      name: "Xóa tin",
      exact: true,
    });
    const confirm = page.getByRole("button", {
      name: "Xóa vĩnh viễn",
      exact: true,
    });
    await deletePost.click();
    await expect(deletePost).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByText(/Bạn không thể khôi phục tin này/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Giữ tin", exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await deletePost.click();
    await confirm.click();
    await expect(
      page.getByRole("heading", { name: "Đã xóa tin vĩnh viễn" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Về Khám phá" }).click();
    await page
      .getByRole("button", { name: "Tin của tôi", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toHaveCount(0);
    for (const visit of [page, outsider]) {
      await visit.goto(reportURL);
      await expect(
        visit.getByRole("heading", {
          name: "Tin không còn tồn tại hoặc không thể xem",
        }),
      ).toBeVisible();
    }
  } finally {
    await outsider.close();
  }
});

test("My posts links to a pending request and preserves a self-recovered post", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(
    !process.env.LOSTLINK_CONNECTION_STATUS,
    "Run on a disposable stack.",
  );
  readDisposableStack(baseURL);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "owner");
  const title = `Ví tự tìm lại ${Date.now()}`;
  const id = await publish(page, "LOST", title);
  const finder = await browser.newPage();
  try {
    await login(finder, "claimant");
    await finder.goto(`/report/${id}`);
    await expect(
      finder.getByRole("button", { name: "Tôi đã tìm thấy đồ" }),
    ).toHaveCount(0);
    await finder
      .getByRole("textbox", { name: "Thông tin đồ nhặt được (riêng tư)" })
      .fill("Ví nâu có khóa đồng, nhặt gần cổng thư viện.");
    await finder.getByRole("button", { name: "Tôi nhặt được đồ này" }).click();
    await expect(finder).toHaveURL(/\/claim\/[0-9a-f-]+$/);

    const myPosts = page.getByRole("link", { name: "Tin của tôi" });
    const myReport = page
      .getByRole("heading", { name: title, exact: true })
      .locator("..");
    await myPosts.click();
    await expect(
      page.getByRole("heading", { name: "Tin của tôi", exact: true }),
    ).toBeVisible();
    await expect(
      myReport.getByText("1 yêu cầu chờ bạn xem", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("button", { name: `Xem yêu cầu: ${title}`, exact: true })
      .click();
    await expect(page).toHaveURL(finder.url());
    await expect(page.getByText(/Ví nâu có khóa đồng/)).toBeVisible();

    await myPosts.click();
    await page
      .getByRole("button", { name: `Mở tin: ${title}`, exact: true })
      .click();
    await page
      .getByRole("button", { name: "Tôi đã tìm thấy đồ", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Xác nhận đã tìm thấy", exact: true })
      .click();
    await expect(
      page.getByText(
        "Đã kết thúc tìm kiếm. Bạn có thể xem lại tin trong Tin của tôi.",
        { exact: true },
      ),
    ).toBeVisible();
    await myPosts.click();
    await page.getByRole("button", { name: "Đang mở", exact: true }).click();
    await expect(
      page.getByText("Đang tải tin của bạn…", { exact: true }),
    ).toBeHidden();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Đã kết thúc", exact: true })
      .click();
    await expect(
      myReport.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      myReport.getByText("Đã tự tìm thấy", { exact: true }),
    ).toBeVisible();
  } finally {
    await finder.close();
  }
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
  await expect(page.getByText(/Kết quả từ khóa và bộ lọc/)).toBeVisible();
});
async function allowOrdinaryPhotoReview(page: Page) {
  await page.route("**/photo-privacy/inspect", (route) =>
    route.fulfill({
      json: {
        width: 100,
        height: 100,
        regions: [],
        ocr_available: true,
        qr_available: true,
      },
    }),
  );
}

async function selectDraftPhoto(page: Page) {
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Chọn ảnh (tối đa 3)", exact: true })
    .click();
  await (await chooser).setFiles("tests/fixtures/item.png");
  await page
    .getByRole("button", { name: "Ảnh không có thông tin riêng", exact: true })
    .click();
}

const sampleSuggestion = {
  suggested_category: "bags",
  suggested_tags: ["Ví / bóp", "Màu nâu"],
  sensitive_document: false,
  quality_notice: null,
};

test("photo suggestions fill an editable draft only when requested and preserve manual fields", async ({
  page,
}) => {
  await page.route("**/analyze-photo", (route) =>
    route.fulfill({ json: sampleSuggestion }),
  );
  await login(page, "owner");
  await page.goto("/report/new");
  const title = page.getByRole("textbox", { name: "Tiêu đề", exact: true });
  const description = page.getByRole("textbox", {
    name: "Mô tả đồ vật",
    exact: true,
  });
  const manualCategory = page.getByRole("button", {
    name: "Điện tử",
    exact: true,
  });
  const suggestedCategory = page.getByRole("button", {
    name: "Túi / ví",
    exact: true,
  });
  const apply = page.getByRole("button", {
    name: "Dùng gợi ý từ ảnh",
    exact: true,
  });

  await allowOrdinaryPhotoReview(page);
  await selectDraftPhoto(page);
  await expect(apply).toBeEnabled();
  await expect(title).toBeEmpty();
  await expect(description).toBeEmpty();
  await expect(suggestedCategory).toHaveAttribute("aria-pressed", "false");
  await apply.click();
  await expect(title).toHaveValue("Ví / bóp · Màu nâu");
  await expect(description).toHaveValue(/Ví \/ bóp, Màu nâu/);
  await expect(suggestedCategory).toHaveAttribute("aria-pressed", "true");
  await title.fill("Tiêu đề do mình sửa");
  await description.fill("");
  await manualCategory.click();
  await apply.click();
  await expect(title).toHaveValue("Tiêu đề do mình sửa");
  await expect(description).toHaveValue(/Ví \/ bóp, Màu nâu/);
  await expect(manualCategory).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\/report\/new$/);
});

test("removed photos, sensitive documents and analysis outages cannot prefill a report", async ({
  page,
}) => {
  await login(page, "owner");
  await page.goto("/report/new");
  const title = page.getByRole("textbox", { name: "Tiêu đề", exact: true });
  const apply = page.getByRole("button", { name: "Dùng gợi ý từ ảnh" });
  const remove = page.getByRole("button", { name: "Bỏ ảnh", exact: true });
  let releaseResponse!: () => void;
  const delayed = new Promise<void>((resolve) => (releaseResponse = resolve));
  let analysisCalls = 0;
  await page.route("**/analyze-photo", async (route) => {
    analysisCalls++;
    if (analysisCalls === 1) {
      await delayed;
      try {
        await route.fulfill({ json: sampleSuggestion });
      } catch {
        // Removing the selected photo can abort the intercepted request.
      }
    } else if (analysisCalls === 2) {
      await route.fulfill({
        json: {
          ...sampleSuggestion,
          sensitive_document: true,
          suggested_category: "documents",
        },
      });
    } else if (analysisCalls === 3) {
      await route.fulfill({ status: 503, json: { detail: "Unavailable" } });
    } else {
      await route.fulfill({
        json: {
          ...sampleSuggestion,
          suggested_category: "other",
          suggested_tags: ["Màu nâu"],
        },
      });
    }
  });

  await allowOrdinaryPhotoReview(page);
  await selectDraftPhoto(page);
  await expect.poll(() => analysisCalls).toBe(1);
  await remove.click();
  await selectDraftPhoto(page);
  releaseResponse();
  await expect(page.getByText(/Hãy che số CCCD/)).toBeVisible();
  await expect(apply).toHaveCount(0);
  await expect(title).toBeEmpty();

  await remove.click();
  await selectDraftPhoto(page);
  await expect(page.getByText(/Chưa có gợi ý từ ảnh/)).toBeVisible();
  await expect(apply).toHaveCount(0);
  await title.fill("Tin vẫn nhập được khi AI ngừng");
  await expect(title).toHaveValue("Tin vẫn nhập được khi AI ngừng");
  await expect(
    page.getByRole("button", { name: "Lưu tin", exact: true }),
  ).toBeEnabled();

  await title.fill("");
  await remove.click();
  await selectDraftPhoto(page);
  await apply.click();
  await expect(title).toBeEmpty();
  await expect(
    page.getByRole("textbox", { name: "Mô tả đồ vật", exact: true }),
  ).toHaveValue(/Màu nâu/);
});
