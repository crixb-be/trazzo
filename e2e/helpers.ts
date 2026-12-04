import { expect, type Page } from "@playwright/test";

/**
 * Creates a project from /metrados and waits until IndexedDB has stored it.
 * The dialog closes after the write commits. Wait for the persisted project detail
 * before navigating away.
 */
export async function createProject(page: Page, name: string): Promise<void> {
  await page.goto("/metrados");
  await page.getByRole("button", { name: "Crear proyecto", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Nuevo proyecto" });
  await dialog.getByPlaceholder("Casa Miraflores").fill(name);
  await dialog.getByRole("button", { name: "Crear proyecto", exact: true }).click();
  await expect(page.locator(".project-dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name, exact: true, level: 1 })).toBeVisible();
}
