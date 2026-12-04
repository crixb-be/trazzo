import { expect, test } from "@playwright/test";
import { createProject } from "./helpers";

test("Estudio abre desde la barra móvil y conserva las marcas del expediente", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");

  const nav = page.getByRole("navigation", { name: "Navegación móvil" });
  await expect(nav.getByRole("link")).toHaveText([
    "Inicio",
    "Normas",
    "Calcular",
    "Proyectos",
    "Bitácora",
    "Estudio",
  ]);
  expect(await nav.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(360);
  const studio = nav.getByRole("link", { name: "Estudio" });
  await studio.click();
  await expect(page).toHaveURL(/\/estudio$/);
  await expect(studio).toHaveAttribute("aria-current", "page");

  for (const title of [
    "Matriz de Relaciones Ponderadas",
    "Honorarios y Propuestas",
    "Identidad y Tarifario del Estudio",
  ]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }

  await expect(page.getByRole("link", { name: "Ir a Proyectos" })).toHaveAttribute(
    "href",
    "/metrados",
  );
  await createProject(page, "Expediente de obra");
  await studio.click();
  await expect(page.getByLabel("Proyecto", { exact: true })).toHaveValue(/.+/);
  await expect(page.getByRole("heading", { name: "Checklist del expediente" })).toBeVisible();

  const item = page.getByRole("checkbox", { name: /Planos de ubicación y localización/ });
  await item.click();
  await expect(item).toBeChecked();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
  await page.reload();
  await expect(item).toBeChecked();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");

  await nav.getByRole("link", { name: "Proyectos" }).click();
  await page
    .getByRole("navigation", { name: "Secciones del proyecto" })
    .getByRole("link", { name: "Expediente", exact: true })
    .click();
  await expect(page).toHaveURL(/[?&]tab=expediente/);
  await expect(item).toBeChecked();
  await expect(page.getByRole("heading", { name: "Documentos del proyecto" })).toBeVisible();
  await studio.click();

  await page.getByRole("button", { name: "Reiniciar" }).click();
  await page
    .getByRole("dialog", { name: "Reiniciar checklist" })
    .getByRole("button", { name: "Reiniciar" })
    .click();
  await expect(item).not.toBeChecked();
  await page.reload();
  await expect(item).not.toBeChecked();

  for (const [label, route] of [
    ["Matriz de Relaciones Ponderadas", "/matriz"],
    ["Honorarios y Propuestas", "/honorarios"],
  ]) {
    await page.getByRole("link", { name: new RegExp(label) }).click();
    await expect(page).toHaveURL(new RegExp(route + "$"));
    await expect(studio).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Proyectos" })).not.toHaveAttribute(
      "aria-current",
      "page",
    );
    const back = page.getByRole("main").getByRole("link", { name: "Estudio", exact: true });
    await expect(back).toHaveAttribute("href", "/estudio");
    await back.click();
  }

  const assistant = page.getByRole("link", { name: "Abrir asistente IA" });
  await assistant.click();
  await expect(assistant).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current]")).toHaveCount(0);

  const avatar = page.getByRole("link", { name: "Abrir cuenta y planes" });
  await avatar.click();
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(avatar).toHaveAttribute("aria-current", "page");
});
