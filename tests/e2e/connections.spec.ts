import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import crypto from "node:crypto";

// This suite writes synthetic accounts/posts only to the disposable local stack.
const enabled = process.env.RUN_LOSTLINK_CONNECTION_E2E === "1";
test.skip(!enabled, "Requires the isolated LostLink connection test stack");

type Account = { email: string; password: string; name: string };

async function login(page: Page, account: Account) {
  await page.goto("/auth");
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(account.email);
  await page
    .getByRole("textbox", { name: "Mật khẩu (ít nhất 8 ký tự)", exact: true })
    .fill(account.password);
  await page
    .getByRole("button", { name: "Đăng nhập", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "Đăng tin", exact: true }),
  ).toBeVisible();
}

for (const kind of ["LOST", "FOUND"] as const) {
  test(`${kind} report: connect, approve, chat both ways, meet, deliver, report`, async ({
    browser,
    request,
    baseURL,
  }) => {
    const runner = process.env.GITHUB_ACTIONS === "true";
    expect(baseURL).toBe(
      runner ? "http://localhost:8081" : "http://localhost:8082",
    );
    const cfg = JSON.parse(
      fs.readFileSync(
        process.env.LOSTLINK_CONNECTION_STATUS ||
          "artifacts/lost-connection-test/status.json",
        "utf8",
      ),
    );
    expect(cfg.API_URL).toBe(
      runner ? "http://127.0.0.1:56321" : "http://127.0.0.1:57321",
    );
    async function createAccount(name: string): Promise<Account> {
      const account = {
        name,
        email: `connection-${crypto.randomUUID()}@example.test`,
        password: crypto.randomBytes(24).toString("base64url"),
      };
      const response = await request.post(
        `${cfg.API_URL}/auth/v1/admin/users`,
        {
          headers: {
            apikey: cfg.SERVICE_ROLE_KEY,
            Authorization: `Bearer ${cfg.SERVICE_ROLE_KEY}`,
          },
          data: {
            email: account.email,
            password: account.password,
            email_confirm: true,
            user_metadata: { display_name: name },
          },
        },
      );
      expect(response.ok()).toBeTruthy();
      return account;
    }
    const authorAccount = await createAccount("Minh"),
      responderAccount = await createAccount("An"),
      outsiderAccount = await createAccount("Khách thử");
    const contexts = await Promise.all([
      browser.newContext({ reducedMotion: "reduce" }),
      browser.newContext({ reducedMotion: "reduce" }),
      browser.newContext(),
    ]);
    const [author, responder, outsider] = await Promise.all(
      contexts.map((c) => c.newPage()),
    );
    const errors: string[] = [];
    for (const p of [author, responder, outsider])
      p.on("pageerror", (e) => errors.push(e.message));
    try {
      await login(author, authorAccount);
      await login(responder, responderAccount);
      await login(outsider, outsiderAccount);
      await author.goto("/report/new");
      await author
        .getByRole("button", {
          name: kind === "LOST" ? "Tôi mất đồ" : "Tôi nhặt được",
          exact: true,
        })
        .click();
      const title = `Ví ${kind} ${Date.now()}`;
      await author
        .getByRole("textbox", { name: "Tiêu đề", exact: true })
        .fill(title);
      await author
        .getByRole("textbox", { name: "Mô tả đồ vật", exact: true })
        .fill(
          "Ví màu nâu tại khu vực trường học Đà Nẵng, dữ liệu kiểm thử tạm.",
        );
      await author
        .getByRole("button", { name: "Túi / ví", exact: true })
        .click();
      await author
        .getByRole("button", { name: "Lưu tin", exact: true })
        .click();
      await expect(
        author.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible();
      const reportURL = author.url();
      const connectName =
        kind === "LOST" ? "Tôi nhặt được đồ này" : "Gửi yêu cầu nhận đồ";
      await expect(
        author.getByRole("button", { name: connectName, exact: true }),
      ).toHaveCount(0);
      await responder.goto(reportURL);
      const details =
        kind === "LOST"
          ? "Tôi nhặt được ví tại quầy lễ tân trường vào sáng nay."
          : "Trong ví của tôi có giấy ghi số thử nghiệm riêng 2917.";
      await responder
        .getByRole("textbox", {
          name:
            kind === "LOST"
              ? "Thông tin đồ nhặt được (riêng tư)"
              : "Bằng chứng sở hữu riêng",
          exact: true,
        })
        .fill(details);
      await responder
        .getByRole("button", { name: connectName, exact: true })
        .click();
      await expect(responder).toHaveURL(/\/claim\//);
      const claimURL = responder.url();
      await expect(
        responder.getByRole("textbox", { name: "Tin nhắn", exact: true }),
      ).toHaveCount(0);
      // Revisiting a report exposes the existing request rather than a duplicate form.
      await responder.goto(reportURL);
      await expect(
        responder.getByRole("button", { name: connectName, exact: true }),
      ).toHaveCount(0);
      await responder.getByRole("link").filter({ hasText: /· #/ }).click();
      await expect(responder).toHaveURL(claimURL);
      await outsider.goto(claimURL);
      await expect(
        outsider.getByRole("button", { name: "Chấp thuận", exact: true }),
      ).toHaveCount(0);
      await expect(outsider.getByText(details, { exact: true })).toHaveCount(0);
      await author.goto(claimURL);
      await expect(author.getByText(details, { exact: true })).toBeVisible();
      await author
        .getByRole("button", { name: "Chấp thuận", exact: true })
        .click();
      await expect(
        author.getByRole("textbox", { name: "Tin nhắn", exact: true }),
      ).toBeVisible();
      await responder
        .getByRole("button", { name: "Làm mới trạng thái", exact: true })
        .click();
      await responder
        .getByRole("textbox", { name: "Tin nhắn", exact: true })
        .fill("Chào Minh, mình là An. Hẹn bạn tại quầy tiếp nhận nhé.");
      await responder
        .getByRole("button", { name: "Gửi tin nhắn", exact: true })
        .click();
      await expect(
        author.getByText(
          "Chào Minh, mình là An. Hẹn bạn tại quầy tiếp nhận nhé.",
          { exact: true },
        ),
      ).toBeVisible();
      await author
        .getByRole("textbox", { name: "Tin nhắn", exact: true })
        .fill("Chào An, mình đồng ý. Mình sẽ mang giấy tờ để đối chiếu.");
      await author
        .getByRole("button", { name: "Gửi tin nhắn", exact: true })
        .click();
      await expect(
        responder.getByText(
          "Chào An, mình đồng ý. Mình sẽ mang giấy tờ để đối chiếu.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        author.getByRole("heading", { name: "An", exact: true }),
      ).toBeVisible();
      await expect(
        responder.getByRole("heading", { name: "Minh", exact: true }),
      ).toBeVisible();
      await author
        .getByRole("button", { name: "Đề xuất lịch nhận đồ", exact: true })
        .click();
      await author
        .getByRole("textbox", { name: "Địa điểm hẹn", exact: true })
        .fill("Quầy tiếp nhận thư viện Đà Nẵng");
      const tomorrow = new Date(Date.now() + 86400000);
      await author
        .getByRole("textbox", { name: "Lịch hẹn · ngày", exact: true })
        .fill(
          `${String(tomorrow.getDate()).padStart(2, "0")}/${String(tomorrow.getMonth() + 1).padStart(2, "0")}/${tomorrow.getFullYear()}`,
        );
      await author
        .getByRole("textbox", { name: "Lịch hẹn · giờ", exact: true })
        .fill("15:00");
      const mapsField = author.getByRole("textbox", {
        name: "Liên kết Google Maps (không bắt buộc)",
        exact: true,
      });
      const pinUrl =
        "https://www.google.com/maps/search/?api=1&query=16.047079%2C108.206230";
      if (kind === "LOST") {
        await mapsField.fill("https://www.google.com.evil.test/maps");
        await author
          .getByRole("button", { name: "Gửi đề xuất lịch hẹn", exact: true })
          .click();
        await expect(author.getByTestId("meeting-form")).toBeVisible();
        await expect(
          author
            .getByRole("alert")
            .filter({ hasText: "Hãy dán liên kết chia sẻ từ Google Maps" }),
        ).toBeVisible();
        await expect(
          author.getByRole("textbox", { name: "Địa điểm hẹn", exact: true }),
        ).toHaveValue("Quầy tiếp nhận thư viện Đà Nẵng");
        await mapsField.fill(pinUrl);
      }
      await author
        .getByRole("button", { name: "Gửi đề xuất lịch hẹn", exact: true })
        .click();
      const mapsButton =
        kind === "LOST"
          ? "Xem ghim trên Google Maps"
          : "Tìm địa chỉ trên Google Maps";
      for (const p of [author, responder]) {
        await expect(
          p.getByRole("button", { name: mapsButton, exact: true }),
        ).toBeVisible();
      }
      await author
        .getByRole("button", { name: "Đề xuất lại lịch hẹn", exact: true })
        .click();
      await expect(mapsField).toHaveValue(kind === "LOST" ? pinUrl : "");
      await author
        .getByRole("button", { name: "Đóng biểu mẫu", exact: true })
        .click();
      // Verify the outgoing destination without depending on Google's network or UI.
      await responder
        .context()
        .route("https://www.google.com/maps/**", (route) =>
          route.fulfill({
            status: 200,
            contentType: "text/html",
            body: "<title>Maps test destination</title>",
          }),
        );
      await responder
        .getByRole("button", { name: mapsButton, exact: true })
        .click();
      await expect(responder).toHaveURL(
        kind === "LOST"
          ? pinUrl
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Quầy tiếp nhận thư viện Đà Nẵng")}`,
      );
      await responder.goBack();
      await expect(
        responder.getByRole("button", { name: mapsButton, exact: true }),
      ).toBeVisible();
      await outsider.reload();
      await expect(
        outsider.getByRole("button", { name: mapsButton, exact: true }),
      ).toHaveCount(0);
      await responder
        .getByRole("button", { name: "Đồng ý lịch hẹn", exact: true })
        .click();
      const holder = kind === "LOST" ? responder : author;
      const recipient = kind === "LOST" ? author : responder;
      await expect(
        holder.getByRole("button", {
          name: "Xác nhận đã giao đồ",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        recipient.getByRole("button", {
          name: "Xác nhận đã giao đồ",
          exact: true,
        }),
      ).toHaveCount(0);
      if (kind === "LOST") {
        await test.step("Share private contact details in chat, then revoke access", async () => {
          await responder.setViewportSize({ width: 375, height: 812 });
          await responder
            .getByRole("button", { name: "Chuyển sang giao diện sáng" })
            .click();
          await author
            .getByRole("button", {
              name: "Đề xuất chia sẻ liên lạc",
              exact: true,
            })
            .click();
          const field = author.getByRole("textbox", {
            name: "Số điện thoại hoặc email",
          });
          const send = author.getByRole("button", {
            name: "Gửi đề xuất liên lạc",
          });
          await field.fill("không hợp lệ");
          await send.click();
          await expect(
            author
              .getByRole("alert")
              .filter({ hasText: "Nhập số điện thoại hoặc email hợp lệ." }),
          ).toBeVisible();
          await field.fill("+1 (202) 555-0142");
          await send.click();

          const card = responder.getByTestId("contact-card");
          const contact = card.getByText("+12025550142", { exact: true });
          const accept = card.getByRole("button", { name: "Đồng ý xem" });
          await expect(accept).toBeVisible();
          await expect(contact).toHaveCount(0);
          await card.scrollIntoViewIfNeeded();
          await expect(card).toBeInViewport();
          expect(
            await responder.evaluate(
              () => document.documentElement.scrollWidth,
            ),
          ).toBeLessThanOrEqual(375);
          expect((await accept.boundingBox())!.height).toBeGreaterThanOrEqual(
            48,
          );
          await responder.screenshot({
            path: test.info().outputPath("contact-pending-375.png"),
          });

          await accept.click();
          await expect(contact).toBeVisible();
          await expect(
            author.getByTestId("contact-card").getByText("Đã đồng ý chia sẻ"),
          ).toBeVisible();
          await expect(outsider.getByTestId("contact-card")).toHaveCount(0);
          await responder.setViewportSize({ width: 844, height: 390 });
          await responder
            .getByRole("button", { name: "Giao diện tối", exact: true })
            .click();
          await card.scrollIntoViewIfNeeded();
          expect(
            await responder.evaluate(
              () => document.documentElement.scrollWidth,
            ),
          ).toBeLessThanOrEqual(844);
          await responder.screenshot({
            path: test.info().outputPath("contact-accepted-844.png"),
          });

          await author.getByRole("button", { name: "Thu hồi đề xuất" }).click();
          await expect(
            card.getByText("Đã thu hồi", { exact: true }),
          ).toBeVisible();
          await expect(contact).toHaveCount(0);

          await responder
            .getByRole("button", { name: "Đề xuất chia sẻ liên lạc" })
            .click();
          await responder
            .getByRole("textbox", { name: "Số điện thoại hoặc email" })
            .fill("handover@example.test");
          await responder
            .getByRole("button", { name: "Gửi đề xuất liên lạc" })
            .click();
          await author.getByRole("button", { name: "Từ chối đề xuất" }).click();
          await expect(
            responder.getByText("Đã từ chối", { exact: true }),
          ).toBeVisible();
          await expect(
            author.getByText("handover@example.test", { exact: true }),
          ).toHaveCount(0);
        });
      }
      for (const width of [375, 1280]) {
        await holder.setViewportSize({ width, height: 850 });
        const map = holder.getByRole("button", {
          name: mapsButton,
          exact: true,
        });
        await map.scrollIntoViewIfNeeded();
        await expect(map).toBeInViewport();
        const mapBox = await map.boundingBox();
        expect(mapBox!.x).toBeGreaterThanOrEqual(0);
        expect(mapBox!.x + mapBox!.width).toBeLessThanOrEqual(width);
        await holder.screenshot({
          path: `artifacts/meeting-maps-${kind}-${width}.png`,
        });
        const confirm = holder.getByRole("button", {
          name: "Xác nhận đã giao đồ",
          exact: true,
        });
        await confirm.scrollIntoViewIfNeeded();
        await expect(confirm).toBeInViewport();
        const box = await confirm.boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
        await holder.screenshot({
          path: `artifacts/connection-${kind}-${width}.png`,
          fullPage: true,
        });
      }
      await holder
        .getByRole("button", { name: "Xác nhận đã giao đồ", exact: true })
        .click();
      await expect(
        recipient.getByRole("heading", {
          name: "Giao trả đã hoàn tất",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        holder.getByRole("button", {
          name: "Xác nhận đã giao đồ",
          exact: true,
        }),
      ).toHaveCount(0);
      await recipient
        .getByRole("textbox", { name: "Nội dung tranh chấp", exact: true })
        .fill(
          "Đây là báo cáo thử: người giao xác nhận nhưng tôi chưa nhận được đồ.",
        );
      await recipient
        .getByRole("button", {
          name: "Tôi chưa nhận được đồ / Báo cáo vấn đề",
          exact: true,
        })
        .click();
      await expect(
        recipient.getByRole("heading", {
          name: "Giao trả đã hoàn tất",
          exact: true,
        }),
      ).toBeVisible();
      await author.goto(reportURL);
      await expect(
        author.getByText("Đã giao trả", { exact: true }),
      ).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      await Promise.all(contexts.map((c) => c.close()));
    }
  });
}
