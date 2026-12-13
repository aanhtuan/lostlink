import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

test.use({ viewport: { width: 390, height: 844 } });
test.skip(
  process.env.RUN_LOSTLINK_CONNECTION_E2E !== "1",
  "Disposable LostLink stack only",
);

test("review a mask before publishing and only store the flattened photo", async ({
  page,
  request,
}) => {
  const cfg = JSON.parse(
    readFileSync(process.env.LOSTLINK_CONNECTION_STATUS!, "utf8"),
  );
  expect(cfg.API_URL).toBe(
    process.env.GITHUB_ACTIONS === "true"
      ? "http://127.0.0.1:56321"
      : "http://127.0.0.1:57321",
  );
  const email = `photo-privacy-${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await request.post(`${cfg.API_URL}/auth/v1/admin/users`, {
    headers: {
      apikey: cfg.SERVICE_ROLE_KEY,
      Authorization: `Bearer ${cfg.SERVICE_ROLE_KEY}`,
    },
    data: {
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: "Ảnh thử" },
    },
  });
  expect(created.ok()).toBeTruthy();
  await page.goto("/auth");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page
    .getByRole("textbox", { name: "Mật khẩu (ít nhất 8 ký tự)", exact: true })
    .fill(password);
  await page
    .getByRole("button", { name: "Đăng nhập", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "Đăng tin", exact: true }),
  ).toBeVisible();
  await page.goto("/report/new");
  const title = `Thẻ thử nghiệm ${randomUUID().slice(0, 8)}`;
  await page
    .getByRole("button", { name: "Tôi nhặt được", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Tiêu đề", exact: true }).fill(title);
  await page
    .getByRole("textbox", { name: "Mô tả đồ vật", exact: true })
    .fill("Dùng thẻ vẽ bằng máy để kiểm tra bản ảnh đã che sau khi đăng.");

  const card = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 420;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 800, 420);
    ctx.fillStyle = "#ff7700";
    ctx.fillRect(310, 200, 180, 20);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Chọn ảnh (tối đa 3)", exact: true })
    .click();
  await (
    await chooser
  ).setFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from(card, "base64"),
  });
  const publish = page.getByRole("button", { name: "Lưu tin", exact: true });
  await expect(publish).toBeDisabled();
  await page
    .getByRole("button", { name: "Thêm vùng che", exact: true })
    .click();
  await page.getByRole("button", { name: "Rộng hơn", exact: true }).click();
  await page
    .getByRole("button", { name: "Xem trước ảnh đã che", exact: true })
    .click();
  await expect(page.getByLabel("Ảnh đã che", { exact: true })).toBeVisible();
  await expect(publish).toBeDisabled();
  await page
    .getByRole("button", { name: "Dùng ảnh đã che", exact: true })
    .click();
  await expect(
    page.getByText("Đã che thông tin", { exact: true }),
  ).toBeVisible();

  const uploaded = page.waitForResponse(
    (res) => res.url().endsWith("/media") && res.request().method() === "POST",
  );
  await publish.click();
  const result = await uploaded;
  expect(result.ok()).toBeTruthy();
  const { id } = await result.json();
  const response = await request.get(`${result.url()}/${id}`, {
    headers: {
      Authorization: (await result.request().allHeaders()).authorization,
    },
  });
  expect(response.ok()).toBeTruthy();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();

  const rgb = await page.evaluate(
    async (jpeg) => {
      const image = new Image();
      image.src = `data:image/jpeg;base64,${jpeg}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      return [
        [0.5, 0.5],
        [0.1, 0.1],
      ].map(([x, y]) =>
        Array.from(
          ctx.getImageData(x * canvas.width, y * canvas.height, 1, 1).data,
        ).slice(0, 3),
      );
    },
    (await response.body()).toString("base64"),
  );
  expect(Math.max(...rgb[0])).toBeLessThan(50);
  expect(Math.min(...rgb[1])).toBeGreaterThan(225);
});
