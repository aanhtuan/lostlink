import { expect, type Page } from "@playwright/test";

export async function signInAdmin(
  page: Page,
  account: { email: string; password: string },
) {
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
  await expect(page).toHaveURL("/admin");
  await expect(
    page.getByRole("heading", { name: "Tổng quan vận hành", exact: true }),
  ).toBeVisible();
}
