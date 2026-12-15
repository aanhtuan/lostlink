import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readDisposableStack } from "./disposable-stack";

test.use({ viewport: { width: 390, height: 844 } });
test.skip(
  process.env.RUN_LOSTLINK_ROUTE_E2E !== "1",
  "Disposable LostLink only",
);

test("one landmark finds pinned reports from different streets and separates area guesses", async ({
  page,
  request,
  baseURL,
}, testInfo) => {
  const cfg = readDisposableStack(baseURL);
  if (process.env.LOSTLINK_LANDMARK_LIGHT === "1") {
    await page.addInitScript(() =>
      localStorage.setItem("lostlink.theme.v2", "light"),
    );
  }
  const word = randomUUID().slice(0, 8);
  const item = `tai nghe ${word}`;
  async function account(role: string) {
    const input = {
      email: `landmark-${role}-${word}@example.test`,
      password: randomUUID(),
    };
    const created = await request.post(`${cfg.API_URL}/auth/v1/admin/users`, {
      headers: {
        apikey: cfg.SERVICE_ROLE_KEY,
        Authorization: `Bearer ${cfg.SERVICE_ROLE_KEY}`,
      },
      data: {
        ...input,
        email_confirm: true,
        user_metadata: { display_name: role },
      },
    });
    expect(created.ok()).toBeTruthy();
    return input;
  }

  const finder = await account("finder");
  const searcher = await account("searcher");
  const signIn = await request.post(
    `${cfg.API_URL}/auth/v1/token?grant_type=password`,
    {
      headers: { apikey: cfg.ANON_KEY },
      data: finder,
    },
  );
  expect(signIn.ok()).toBeTruthy();
  const { access_token } = await signIn.json();
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const box = (name: string) =>
    page.getByRole("textbox", { name, exact: true });
  const heading = (name: string) =>
    page.getByRole("heading", { name, exact: true });

  // CI keeps the geocoder and tile service predictable; all DB calls use real Supabase.
  if (process.env.LOSTLINK_LIVE_LANDMARK !== "1") {
    await page.route("**/journey/landmark", async (route) => {
      const headers = {
        "Access-Control-Allow-Origin": new URL(page.url()).origin,
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      };
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers });
        return;
      }
      expect(route.request().postDataJSON()).toEqual({
        landmark: "gần Cầu Rồng",
      });
      await route.fulfill({
        headers,
        json: {
          point: { lat: 16.061, lng: 108.227 },
          label: "Cầu Rồng, Đà Nẵng",
          area_hint: "Cầu Rồng",
        },
      });
    });
    await page.route("https://tiles.stadiamaps.com/**", (route) =>
      route.fulfill({
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jw2kAAAAASUVORK5CYII=",
          "base64",
        ),
      }),
    );
  }

  await page.goto("/auth");
  await box("Email").fill(searcher.email);
  await box("Mật khẩu (ít nhất 8 ký tự)").fill(searcher.password);
  await btn("Đăng nhập").last().click();
  await btn("Tìm theo hành trình").click();
  await btn("Điền thủ công").click();
  await box("Đồ bị mất").fill(item);
  await box("Điểm đã ghé 1").fill("gần Cầu Rồng");
  await expect(heading("Quét quanh mốc")).toBeVisible();
  await expect(btn("Vẽ tuyến đường")).toHaveCount(0);
  const resolved = page.waitForResponse(
    (r) =>
      r.url().endsWith("/journey/landmark") && r.request().method() === "POST",
  );
  await btn("Xác định mốc").focus();
  await page.keyboard.press("Enter");
  const resolution = await resolved;
  expect(resolution.ok()).toBeTruthy();
  const { point, area_hint, label } = await resolution.json();
  expect(area_hint).toBe("Cầu Rồng");
  expect(label).toContain("Cầu Rồng");
  await expect(heading(`Mốc tìm kiếm: ${label}`)).toBeFocused();
  const map = page.getByRole("region", { name: "Bản đồ phạm vi quanh mốc" });
  await expect(map.locator("path.lostlink-landmark-radius")).toBeVisible();
  if (process.env.LOSTLINK_LIVE_LANDMARK === "1") {
    await map
      .locator(".leaflet-tile-loaded")
      .first()
      .waitFor({ timeout: 3500 })
      .catch(() => {});
  }

  async function post(title: string, area: string, delta?: number) {
    const response = await request.post(
      `${cfg.API_URL}/rest/v1/rpc/save_report_with_found_pin`,
      {
        headers: {
          apikey: cfg.ANON_KEY,
          Authorization: `Bearer ${access_token}`,
        },
        data: {
          p_id: randomUUID(),
          p_kind: "FOUND",
          p_title: `${item} ${title}`,
          p_description: "Nhặt được ở một địa điểm công cộng.",
          p_category: "electronics",
          p_area: `${area}, Đà Nẵng`,
          p_occurred_at: new Date().toISOString(),
          p_lat: delta === undefined ? null : point.lat,
          p_lng: delta === undefined ? null : point.lng + delta,
        },
      },
    );
    expect(response.ok()).toBeTruthy();
  }

  await post("ở đầu hẻm", "Trần Hưng Đạo", 0.0018);
  await post("ở đường bên", "An Hải", 0.004);
  await post("bên kia cầu", "Đường gần cầu", 0.007);
  await post("chỉ trong 2 km", "Đường ngoài mốc", 0.011);
  await post("ở ngoài phạm vi", "Cầu Rồng", 0.021);
  await post("ở bãi xe", "Bãi xe Cầu Rồng");
  await page.getByTestId("landmark-panel").screenshot({
    path: testInfo.outputPath("landmark-preview.png"),
  });
  await btn("Quét trong 300 m").click();
  await expect(heading("Trong bán kính 300 m")).toBeVisible();
  await expect(heading(`${item} ở đầu hẻm`)).toBeVisible();
  await expect(heading(`${item} ở đường bên`)).toHaveCount(0);
  const maybe = heading("Có thể gần đây");
  await expect(maybe).toBeVisible();
  await expect(page.getByText(/chưa có ghim để đo khoảng cách/)).toBeVisible();
  await expect(heading(`${item} ở bãi xe`)).toBeVisible();
  await btn("Mở rộng lên 500 m").click();
  await expect(heading("Trong bán kính 500 m")).toBeVisible();
  await expect(heading(`${item} ở đường bên`)).toBeVisible();
  await expect(heading(`${item} bên kia cầu`)).toHaveCount(0);
  await btn("Mở rộng lên 1 km").focus();
  await page.keyboard.press("Enter");
  await expect(heading("Trong bán kính 1 km")).toBeVisible();
  await expect(heading(`${item} bên kia cầu`)).toBeVisible();
  await expect(heading(`${item} chỉ trong 2 km`)).toHaveCount(0);
  await expect(heading(`${item} ở ngoài phạm vi`)).toHaveCount(0);
  await btn("Mở rộng lên 2 km").click();
  await expect(heading("Trong bán kính 2 km")).toBeVisible();
  await expect(heading(`${item} chỉ trong 2 km`)).toBeVisible();
  await expect(heading(`${item} ở ngoài phạm vi`)).toHaveCount(0);
  await expect(btn("Mở rộng lên 2 km")).toHaveCount(0);

  for (const [width, height] of [
    [320, 740],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(btn("Sửa thông tin tìm kiếm")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    if (width === 390 || width === 1280) {
      await page.getByTestId("journey-results").screenshot({
        path: testInfo.outputPath(`landmark-results-${width}.png`),
      });
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await heading(`${item} ở đầu hẻm`).click();
  await expect(page).toHaveURL(/\/report\/[a-f0-9-]+$/);
  await page.goto("/report/new");
  await page.getByText("Tôi nhặt được", { exact: true }).click();
  await box("Khu vực (không cần địa chỉ nhà)").fill("Cầu Rồng, Đà Nẵng");
  await btn("Ghim vị trí").click();
  await box("Tên địa điểm công cộng").fill("gần Cầu Rồng");
  await btn("Tìm địa điểm").click();
  await expect(
    page.getByText(`Gợi ý: ${label}`, { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Đã đặt ghim", { exact: true })).toHaveCount(0);
  await btn("Dùng địa điểm này").click();
  await expect(page.getByText("Đã đặt ghim", { exact: true })).toBeVisible();
});
