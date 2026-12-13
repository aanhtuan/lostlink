import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { signInAdmin } from "./admin-sign-in";

const users = JSON.parse(
  fs.readFileSync(
    process.env.LOSTLINK_TEST_ACCOUNTS || "artifacts/local-demo.json",
    "utf8",
  ),
);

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
    await expect(page).toHaveURL(isAdmin ? "/admin" : "/");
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
      { width: 320, height: 720 },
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
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true);
      if (viewport.width < 560) {
        await expect(
          page.getByRole("button", { name: "Đăng tin", exact: true }),
        ).toBeInViewport();
        await expect(
          page.getByRole("link", { name: "Mở tài khoản" }),
        ).toBeInViewport();
      }
      await page.screenshot({
        path: `artifacts/account-${identity}-${viewport.width}.png`,
        fullPage: true,
      });
    }
    expect(errors).toEqual([]);
  });
}

test("the shared sign-in routes administrators to the workspace and logs out to the same form", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/admin");
  await expect(page).toHaveURL("/auth");
  await signInAdmin(page, users.admin);
  await expect(page.getByRole("button", { name: "Đăng tin" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Khám phá" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Mở tài khoản" })).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL("/auth");
  await expect(
    page.getByRole("textbox", { name: "Email", exact: true }),
  ).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL("/auth");
});

test("admin dashboard routes to work queues and filters real account roles", async ({
  page,
}) => {
  await signInAdmin(page, users.admin);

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
    page.getByRole("status", { name: "" }).filter({ hasText: /việc đang chờ/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Cơ cấu việc đang chờ" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Xem số liệu theo ngày" }).click();
  const days = page.getByTestId("admin-activity-days").getByText(/Tiếp nhận:/);
  await expect(days).toHaveCount(7);
  await expect(
    page.getByRole("heading", { name: "Tin đăng mới" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Xem số tin theo ngày" }).click();
  const postDays = page
    .getByTestId("admin-post-activity-days")
    .getByText(/Báo mất:.*Nhặt được:/);
  await expect(postDays).toHaveCount(7);
  for (const span of [14, 30]) {
    const range = page.getByRole("button", {
      name: `${span} ngày`,
      exact: true,
    });
    await range.click();
    await expect(range).toHaveAttribute("aria-pressed", "true");
    await expect(days).toHaveCount(span);
    await expect(postDays).toHaveCount(span);
  }
  await page.getByRole("button", { name: "Ẩn số liệu theo ngày" }).click();
  await page.getByRole("button", { name: "Ẩn số tin theo ngày" }).click();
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
  await expect(page.getByText("An", { exact: true }).first()).toBeVisible();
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
