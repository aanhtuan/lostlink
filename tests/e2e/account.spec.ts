import { test, expect } from "@playwright/test";
import fs from "node:fs";

const users = JSON.parse(fs.readFileSync("artifacts/local-demo.json", "utf8"));

for (const [identity, name, isAdmin] of [
  ["owner", "Minh", false],
  ["claimant", "An", false],
  ["admin", "Quản trị LostLink", true],
] as const) {
  test(`account ${identity} shows the account role independently of lost/found activity`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/auth");
    await page
      .getByRole("textbox", { name: "Email", exact: true })
      .fill(users[identity].email);
    await page
      .getByRole("textbox", { name: "Mật khẩu (ít nhất 8 ký tự)", exact: true })
      .fill(users[identity].password);
    await page
      .getByRole("button", { name: "Đăng nhập", exact: true })
      .last()
      .click();
    await expect(page).toHaveURL("/");
    await page.goto("/account");
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(`Vai trò: ${isAdmin ? "Quản trị viên" : "Người dùng"}`, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText(/Người mất|Người nhặt/)).toHaveCount(0);
    const adminLink = page.getByRole("link", {
      name: "Quản trị →",
      exact: true,
    });
    await expect(adminLink).toHaveCount(isAdmin ? 1 : 0);

    if (isAdmin) {
      await adminLink.click();
      await expect(
        page.getByRole("heading", { name: "Tổng quan vận hành", exact: true }),
      ).toBeVisible();
    } else {
      // Both participants can choose either report type using the same account.
      await page.goto("/report/new");
      await page
        .getByRole("button", { name: "Tôi nhặt được", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Tôi mất đồ", exact: true })
        .click();
      await page.goto("/admin");
      await expect(
        page.getByText("Tài khoản của bạn không có quyền quản trị", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Tổng quan vận hành", exact: true }),
      ).toHaveCount(0);
    }

    await page.goto("/account");
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport);
      const role = page.getByText(
        `Vai trò: ${isAdmin ? "Quản trị viên" : "Người dùng"}`,
        { exact: true },
      );
      await role.scrollIntoViewIfNeeded();
      await expect(role).toBeInViewport();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        ),
      ).toBe(false);
      await page.screenshot({
        path: `artifacts/account-${identity}-${viewport.width}.png`,
        fullPage: true,
      });
    }
    expect(errors).toEqual([]);
  });
}

test("admin dashboard routes to work queues and filters real account roles", async ({
  page,
}) => {
  await page.goto("/auth");
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(users.admin.email);
  await page
    .getByRole("textbox", { name: "Mật khẩu (ít nhất 8 ký tự)", exact: true })
    .fill(users.admin.password);
  await page
    .getByRole("button", { name: "Đăng nhập", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL("/");
  await page.goto("/admin");

  const overview = page.getByRole("heading", { name: "Tổng quan vận hành" });
  const overviewNav = page.getByRole("button", {
    name: "Tổng quan",
    exact: true,
  });
  await expect(overview).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Hoạt động gần đây" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("status", { name: "" })
      .filter({ hasText: /hồ sơ đang chờ/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /^Mở hồ sơ:/ })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Về tổng quan" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mở hồ sơ và giải trình" }).click();
  await expect(
    page.getByRole("button", { name: "Làm mới hồ sơ" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Về tổng quan" }).click();
  await page.getByRole("button", { name: "Mở nhật ký quản trị" }).click();
  await expect(
    page.getByRole("heading", { name: "Nhật ký quản trị" }),
  ).toBeVisible();
  await overviewNav.click();

  await page
    .getByRole("button", { name: "Xem tin bị báo cáo", exact: true })
    .click();
  const complaints = page.getByRole("button", {
    name: "Tin bị báo cáo",
    exact: true,
  });
  await expect(complaints).toHaveAttribute("aria-pressed", "true");
  await overviewNav.click();
  await page
    .getByRole("button", { name: "Xem khiếu nại", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Khiếu nại chờ xét", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Tài khoản", exact: true }).click();
  const directory = page.getByRole("heading", {
    name: "Quản lý tài khoản",
    exact: true,
  });
  await expect(directory).toBeVisible();
  const search = page.getByRole("textbox", {
    name: "Tên tài khoản",
    exact: true,
  });
  const find = page.getByRole("button", { name: "Tìm kiếm", exact: true });
  const adminOnly = page.getByRole("button", {
    name: "Quản trị viên",
    exact: true,
  });
  const userOnly = page.getByRole("button", {
    name: "Người dùng",
    exact: true,
  });

  await expect(userOnly).toHaveAttribute("aria-pressed", "true");
  await search.fill("Quản trị LostLink");
  await find.click();
  await adminOnly.click();
  await expect(
    page.getByText("Quản trị LostLink (Bạn)", { exact: true }),
  ).toBeVisible();
  await userOnly.click();
  await expect(
    page.getByText("Không tìm thấy tài khoản. Thử đổi từ khóa hoặc bộ lọc.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Quản trị LostLink (Bạn)", { exact: true }),
  ).toHaveCount(0);

  await search.fill("An");
  await find.click();
  await expect(page.getByText("An", { exact: true })).toBeVisible();
  await adminOnly.click();
  await expect(page.getByText("An", { exact: true })).toHaveCount(0);

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(directory).toBeVisible();
  await page.getByRole("button", { name: "Mở mục quản trị" }).click();
  await overviewNav.click();
  await expect(overview).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Mở mục quản trị" }),
  ).toHaveAttribute("aria-expanded", "false");

  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});
