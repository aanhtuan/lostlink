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
        page.getByRole("heading", { name: "Lý do thao tác", exact: true }),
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
        page.getByRole("heading", { name: "Lý do thao tác", exact: true }),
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
