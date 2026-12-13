import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

test.use({ viewport: { width: 390, height: 844 } });
test.skip(
  process.env.RUN_LOSTLINK_CONNECTION_E2E !== "1",
  "Disposable LostLink stack only",
);

test("extract and edit a journey, then open one of the grouped found reports", async ({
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
  const email = `journey-${randomUUID()}@example.test`;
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
      user_metadata: { display_name: "Hành trình thử" },
    },
  });
  expect(created.ok()).toBeTruthy();
  const session = await request.post(
    `${cfg.API_URL}/auth/v1/token?grant_type=password`,
    {
      headers: { apikey: cfg.ANON_KEY },
      data: { email, password },
    },
  );
  expect(session.ok()).toBeTruthy();
  const { access_token } = await session.json();
  const word = randomUUID()
    .slice(0, 8)
    .replace(/\d/g, (digit) => "abcdefghij"[Number(digit)]);
  const item = `tai nghe ${word}`;

  const titles = [`${item} ở quán`, `${item} trong trường`];
  async function seed(area: string, title: string, kind = "FOUND") {
    const response = await request.post(
      `${cfg.API_URL}/rest/v1/rpc/save_report`,
      {
        headers: {
          apikey: cfg.ANON_KEY,
          Authorization: `Bearer ${access_token}`,
        },
        data: {
          p_id: randomUUID(),
          p_kind: kind,
          p_title: title,
          p_area: area,
          p_description:
            "Dữ liệu tổng hợp để kiểm thử tìm theo các điểm đã ghé.",
          p_category: "electronics",
          p_occurred_at: new Date().toISOString(),
        },
      },
    );
    expect(response.ok()).toBeTruthy();
  }
  await seed("Quán cà phê Duy Tân, Đà Nẵng", titles[0]);
  await seed("Trường VKU, Đà Nẵng", titles[1]);
  await seed("Trường VKU, Đà Nẵng", `${item} tin báo mất`, "LOST");
  await seed("Duy Tân, Hà Nội", `${item} ngoài Đà Nẵng`);

  await page.goto("/auth");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page
    .getByRole("textbox", { name: "Mật khẩu (ít nhất 8 ký tự)", exact: true })
    .fill(password);
  await page
    .getByRole("button", { name: "Đăng nhập", exact: true })
    .last()
    .click();
  await page
    .getByRole("button", { name: "Tìm theo hành trình", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Bạn đã đi đâu?", exact: true })
    .fill(
      `Sáng mình ghé quán cà phê ở Duy Tân, rồi tới trường. Đến trưa mới biết mất ${item}.`,
    );
  await page.getByRole("button", { name: "Tách lời kể", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Đồ bị mất", exact: true }),
  ).toHaveValue(item);
  await expect(
    page.getByRole("textbox", { name: "Điểm đã ghé 1", exact: true }),
  ).toHaveValue("Duy Tân");
  await expect(page.getByText(/Giờ gợi ý: 05:00–14:00/)).toBeVisible();
  const second = page.getByRole("textbox", {
    name: "Điểm đã ghé 2",
    exact: true,
  });
  await expect(second).toHaveValue("trường");
  await second.fill("Trường VKU");
  await page
    .getByRole("button", { name: "Tìm đồ nhặt được", exact: true })
    .click();
  for (const area of ["Duy Tân", "Trường VKU"])
    await expect(
      page.getByRole("heading", { name: area, exact: true }),
    ).toBeVisible();
  for (const title of titles)
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: `${item} tin báo mất`, exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: `${item} ngoài Đà Nẵng`, exact: true }),
  ).toHaveCount(0);
  await page.getByRole("heading", { name: titles[1], exact: true }).click();
  await expect(page).toHaveURL(/\/report\/[a-f0-9-]+$/);
  await expect(
    page.getByRole("heading", { name: titles[1], exact: true }),
  ).toBeVisible();
  await page.goto("/report/new");
  await expect(
    page.getByRole("textbox", {
      name: "Khu vực (không cần địa chỉ nhà)",
      exact: true,
    }),
  ).toHaveValue("Đà Nẵng");
});
