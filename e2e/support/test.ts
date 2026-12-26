import { test as base, expect, type Page } from "@playwright/test";
import { FakeApi, list } from "./api";

/** A fake API that already answers what every screen of the shell asks for. */
export const test = base.extend<{ api: FakeApi }>({
  api: [
    async ({ page }, use) => {
      const api = await FakeApi.install(page);
      api
        .on("GET /telemetry/incidents/summary", {
          open_count: 0,
          last_24h_count: 0,
        })
        .on("GET /telemetry/warnings", list())
        .on("GET /shipments", list());
      await use(api);
      expect(api.unexpected, "requests without a fixture").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function signIn(
  page: Page,
  role: "driver" | "dock",
  path: string,
) {
  await page.goto("/en/login");
  await page.getByLabel("Email").fill(`${role}@company.example`);
  await page.getByLabel(/^Password/).fill("correct-horse-battery");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.endsWith("/login"));
  await page.goto(path);
}
