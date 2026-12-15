import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

// Route geometry fixture; the Leaflet map, report publishing, and PostGIS are real.
test.skip(
  process.env.RUN_LOSTLINK_ROUTE_E2E !== "1",
  "Requires disposable Supabase and an Expo web instance",
);

test("find pins on the selected route or only near a plausible alternate", async ({
  page,
  request,
}) => {
  const config = JSON.parse(
    readFileSync(process.env.LOSTLINK_CONNECTION_STATUS!, "utf8"),
  );
  expect(["http://127.0.0.1:59321", "http://127.0.0.1:56321"]).toContain(
    config.API_URL,
  );
  expect(
    config.API_URL === "http://127.0.0.1:59321" ||
      process.env.GITHUB_ACTIONS === "true",
  ).toBe(true);
  const word = randomUUID().slice(0, 8);
  const keyword = `sạc dự phòng ${word}`;
  const lat = 16.045,
    lng = 108.21056;
  const date = new Date().toISOString();
  const path = [
    { lat: 16.047, lng: 108.214 },
    { lat: 16.047, lng: 108.21 },
    { lat: 16.043, lng: 108.21 },
  ];
  const alternate = [
    path[0],
    { lat: 16.046, lng: 108.2155 },
    { lat: 16.043, lng: 108.2155 },
    path[2],
  ];
  const box = (name: string) =>
    page.getByRole("textbox", { name, exact: true });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });

  async function makeAccount(role: string) {
    const input = {
      email: `route-${role}-${word}@example.test`,
      password: randomUUID(),
    };
    const created = await request.post(
      `${config.API_URL}/auth/v1/admin/users`,
      {
        headers: {
          apikey: config.SERVICE_ROLE_KEY,
          Authorization: `Bearer ${config.SERVICE_ROLE_KEY}`,
        },
        data: {
          ...input,
          email_confirm: true,
          user_metadata: { display_name: role },
        },
      },
    );
    expect(created.ok()).toBeTruthy();
    return input;
  }
  async function signIn(input: { email: string; password: string }) {
    await page.goto("/auth");
    await box("Email").fill(input.email);
    await box("Mật khẩu (ít nhất 8 ký tự)").fill(input.password);
    await btn("Đăng nhập").last().click();
    await btn("Tìm theo hành trình").waitFor();
  }

  // Keep CI independent of tile-provider uptime.
  await page.route("https://tiles.stadiamaps.com/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jw2kAAAAASUVORK5CYII=",
        "base64",
      ),
    }),
  );
  const finder = await makeAccount("finder");
  const reader = await makeAccount("reader");
  await signIn(finder);
  await page.goto("/report/new");
  await page.getByText("Tôi nhặt được", { exact: true }).click();
  await box("Tiêu đề").fill(`${keyword} ở đầu hẻm`);
  await box("Khu vực (không cần địa chỉ nhà)").fill(
    "Hẻm Nguyễn Hữu Thọ, Đà Nẵng",
  );
  await box("Mô tả đồ vật").fill(
    "Nhặt được tại đầu hẻm, gần đoạn đường có chỗ dừng xe.",
  );
  await btn("Ghim vị trí").click();
  await box("Tọa độ vị trí").fill(`${lat}, ${lng}`);
  await btn("Dùng tọa độ").click();
  await expect(page.getByText("Đã đặt ghim", { exact: true })).toBeVisible();
  await btn("Lưu tin").last().click();
  await expect(page).toHaveURL(/\/report\/[a-f\d-]+$/);
  const detail = new URL(page.url()).pathname;

  const signedIn = await request.post(
    `${config.API_URL}/auth/v1/token?grant_type=password`,
    {
      headers: { apikey: config.ANON_KEY },
      data: finder,
    },
  );
  expect(signedIn.ok()).toBeTruthy();
  const { access_token } = await signedIn.json();
  for (const [title, fallback, latitude, longitude] of [
    ["ngoài 150 m", false, 16.045, 108.212],
    ["chỉ trong 2 km", false, 16.045, 108.197],
    ["xa tuyến", false, 16.045, 108.186],
    ["chỉ trong 1 km quanh tuyến phụ", false, 16.043, 108.2234],
    ["gần Xô Viết Nghệ Tĩnh", false, 16.043, 108.2155],
    ["gần cả hai tuyến", false, 16.047, 108.214],
    ["chỉ có tên quận", true, null, null],
  ] as const) {
    const report = await request.post(
      `${config.API_URL}/rest/v1/rpc/save_report_with_found_pin`,
      {
        headers: {
          apikey: config.ANON_KEY,
          Authorization: `Bearer ${access_token}`,
        },
        data: {
          p_id: randomUUID(),
          p_kind: "FOUND",
          p_title: `${keyword} ${title}`,
          p_description: "Nhặt được món đồ ở một địa điểm công cộng.",
          p_category: "electronics",
          p_area:
            title === "gần Xô Viết Nghệ Tĩnh"
              ? "Xô Viết Nghệ Tĩnh, Đà Nẵng"
              : fallback
                ? "Hải Châu, Đà Nẵng"
                : "Đường Hải Châu, Đà Nẵng",
          p_occurred_at: date,
          p_lat: latitude,
          p_lng: longitude,
        },
      },
    );
    expect(report.ok()).toBeTruthy();
  }
  await page.evaluate(() => localStorage.clear());
  await signIn(reader);

  await page.route("**/journey/route", (route) => {
    const headers = {
      "Access-Control-Allow-Origin": new URL(page.url()).origin,
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    expect(route.request().postDataJSON().stops).toEqual([
      "Duy Tân, Hải Châu",
      "Nguyễn Hữu Thọ",
    ]);
    return route.fulfill({
      headers,
      json: {
        routes: [
          { distance_m: 800, path, stops: [path[0], path[2]] },
          { distance_m: 1060, path: alternate, stops: [path[0], path[2]] },
        ],
      },
    });
  });
  await btn("Tìm theo hành trình").click();
  await btn("Điền thủ công").click();
  await box("Đồ bị mất").fill(keyword);
  await box("Điểm đã ghé 1").fill("Duy Tân, Hải Châu");
  await btn("Thêm điểm đã ghé").click();
  await box("Điểm đã ghé 2").fill("Nguyễn Hữu Thọ");
  await btn("Vẽ tuyến đường").click();
  const map = page.getByRole("region", { name: "Tuyến đường dùng để tìm" });
  await expect(map.locator("path.lostlink-route-line")).toBeVisible();
  await expect(map.locator("path.lostlink-alternate-line")).toHaveCount(0);
  await expect(
    map.getByRole("link", { name: "© OpenStreetMap" }),
  ).toBeVisible();
  await btn("Dùng tuyến này và tìm").click();
  const near = page.getByRole("heading", {
    name: `${keyword} ở đầu hẻm`,
    exact: true,
  });
  const farther = page.getByRole("heading", {
    name: `${keyword} ngoài 150 m`,
    exact: true,
  });
  const far = page.getByRole("heading", {
    name: `${keyword} xa tuyến`,
    exact: true,
  });
  const alternateOnly = page.getByRole("heading", {
    name: `${keyword} gần Xô Viết Nghệ Tĩnh`,
    exact: true,
  });
  const shared = page.getByRole("heading", {
    name: `${keyword} gần cả hai tuyến`,
    exact: true,
  });
  await expect(
    page.getByRole("heading", { name: "Dọc tuyến · 150 m" }),
  ).toBeVisible();
  await expect(near).toBeVisible();
  await expect(farther).toHaveCount(0);
  await expect(far).toHaveCount(0);
  await expect(alternateOnly).toHaveCount(0);
  await expect(shared).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Cùng khu vực" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: `${keyword} chỉ có tên quận` }),
  ).toBeVisible();
  await btn("Mở rộng lên 300 m").click();
  await expect(farther).toBeVisible();
  await expect(far).toHaveCount(0);
  await expect(alternateOnly).toHaveCount(0);

  await btn("Xem các tuyến có thể đã đi").click();
  const toggle = page.getByRole("switch", {
    name: "Không nhớ rõ đường đã đi",
  });
  await expect(toggle).toBeChecked();
  await expect(map.locator("path.lostlink-alternate-line")).toBeVisible();
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).not.toBeChecked();
  await expect(map.locator("path.lostlink-alternate-line")).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toBeChecked();
  const combined = page.waitForResponse(
    (response) =>
      response.url().endsWith("/rpc/journey_route_matches") &&
      response.request().method() === "POST",
  );
  await btn("Tìm trên 2 tuyến").click();
  const combinedResponse = await combined;
  expect(combinedResponse.ok()).toBe(true);
  expect(combinedResponse.request().postDataJSON().p_alternates).toEqual([
    alternate,
  ]);
  const matches = await combinedResponse.json();
  expect(
    matches.find((r: { title: string }) =>
      r.title.endsWith("Xô Viết Nghệ Tĩnh"),
    )?.match_type,
  ).toBe("alternate");
  expect(
    matches.filter((r: { title: string }) =>
      r.title.endsWith("gần cả hai tuyến"),
    ),
  ).toMatchObject([{ match_type: "route" }]);
  await expect(
    page.getByRole("heading", { name: "Gần tuyến có thể đã đi" }),
  ).toBeVisible();
  await expect(alternateOnly).toBeVisible();
  await expect(shared).toHaveCount(1);
  await expect(far).toHaveCount(0);
  await btn("Mở rộng lên 300 m").click();
  await expect(farther).toBeVisible();
  await expect(alternateOnly).toBeVisible();
  await expect(far).toHaveCount(0);
  const kilometreOnly = page.getByRole("heading", {
    name: `${keyword} chỉ trong 1 km quanh tuyến phụ`,
    exact: true,
  });
  await expect(kilometreOnly).toHaveCount(0);
  await btn("Mở rộng lên 1 km").click();
  await expect(
    page.getByRole("heading", { name: "Dọc tuyến · 1 km" }),
  ).toBeVisible();
  await expect(kilometreOnly).toBeVisible();
  await expect(far).toHaveCount(0);
  const twoKilometresOnly = page.getByRole("heading", {
    name: `${keyword} chỉ trong 2 km`,
    exact: true,
  });
  await expect(twoKilometresOnly).toHaveCount(0);
  await btn("Mở rộng lên 2 km").click();
  await expect(
    page.getByRole("heading", { name: "Dọc tuyến · 2 km" }),
  ).toBeVisible();
  await expect(twoKilometresOnly).toBeVisible();
  await expect(far).toHaveCount(0);
  await expect(btn("Mở rộng lên 2 km")).toHaveCount(0);
  await near.click();
  await expect(page).toHaveURL(new RegExp(`${detail}$`));
});
