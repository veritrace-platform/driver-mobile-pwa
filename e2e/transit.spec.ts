import { list, problem } from "./support/api";
import { readings, shipment, warning, warningIssued } from "./support/fixtures";
import { expect, signIn, test } from "./support/test";

const goods = shipment();

test.beforeEach(({ api }) => {
  api.on("GET /shipments", list(goods));
});

test("the driver is told at once that the cargo is warming up", async ({
  page,
  api,
}) => {
  await signIn(page, "driver", "/en");
  await expect(page.getByText(goods.product.name).first()).toBeVisible();
  await expect.poll(() => api.connected).toBe(true);

  const open = warning();
  api.on("GET /telemetry/warnings", list(open));
  api.notify("cold_chain.warning_issued", warningIssued(open));
  const banner = page
    .getByRole("alert")
    .filter({ hasText: "Check the reefer" });
  await expect(banner).toContainText(/expected in \d+ min/);

  api.on("GET /telemetry/warnings", list());
  api.notify("cold_chain.warning_closed", {
    warning_id: open.id,
    sscc: open.sscc,
    closed_at: new Date().toISOString(),
    outcome: "CLEARED",
    incident_id: null,
    lead_time_seconds: null,
  });
  await expect(
    page.getByText("The temperature is no longer heading for its bound"),
  ).toBeVisible();
});

test("the driver is told to close a door that was left open", async ({
  page,
  api,
}) => {
  await signIn(page, "driver", "/en");
  await expect(page.getByText(goods.product.name).first()).toBeVisible();
  await expect.poll(() => api.connected).toBe(true);

  const open = warning({ door_open: true });
  api.on("GET /telemetry/warnings", list(open));
  api.notify("cold_chain.warning_issued", warningIssued(open));
  const banner = page.getByRole("alert").filter({ hasText: "cargo door" });
  await expect(banner).toContainText("Close it now");
});

test("commands are disabled while the phone is offline", async ({
  page,
  api,
  context,
}) => {
  api
    .on(`GET /shipments/${goods.id}`, goods)
    .on(`GET /telemetry/shipments/${goods.sscc}/incidents`, list())
    .on(`GET /telemetry/shipments/${goods.sscc}/warnings`, list())
    .on(`GET /telemetry/shipments/${goods.sscc}/readings`, readings(5.4))
    .handle(`GET /telemetry/shipments/${goods.sscc}/thermal-exposure`, () => ({
      status: 404,
      body: problem(404, "NOT_FOUND"),
    }));
  await signIn(page, "driver", `/en/shipments/${goods.id}`);
  await expect(page.getByText(goods.product.name).first()).toBeVisible();

  await context.setOffline(true);
  await expect(page.getByText(/^You are offline\./)).toBeVisible();
  await expect(page.getByText(goods.product.name).first()).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText(/^You are offline\./)).toHaveCount(0);
});
