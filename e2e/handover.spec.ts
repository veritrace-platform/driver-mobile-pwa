import { list, problem } from "./support/api";
import { reducedExposure, shipment, tenants } from "./support/fixtures";
import { expect, signIn, test } from "./support/test";

test("a wrong pickup code can be corrected before the goods are taken over", async ({
  page,
  api,
  context,
}) => {
  const goods = shipment({ status: "CREATED", picked_up_at: null });
  const { latitude, longitude } = goods.origin;
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude, longitude, accuracy: 12 });

  api
    .on("GET /shipments", list(goods))
    .on(`GET /shipments/${goods.id}`, goods)
    .handle(`POST /shipments/${goods.id}/pickup`, ({ body }) =>
      (body as { code: string }).code === "482913"
        ? { body: { ...goods, status: "IN_TRANSIT" } }
        : {
            status: 422,
            body: problem(422, "PICKUP_CODE_INVALID", {
              remaining_attempts: 4,
            }),
          },
    );
  await signIn(page, "driver", `/en/shipments/${goods.id}/pickup`);

  await page.getByRole("button", { name: "Open Camera Scanner" }).click();
  // Without a camera, the scanner asks for the code to be typed.
  await page.getByRole("textbox").fill(goods.sscc);
  await page.getByRole("button", { name: "Confirm" }).click();

  const submitCode = async (code: string) => {
    for (const [index, digit] of [...code].entries()) {
      await page.getByLabel(`Code digit ${index + 1}`).fill(digit);
    }
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Confirm Pickup" }).click();
  };
  await submitCode("111111");
  await expect(
    page.getByText("Incorrect pickup code (4 attempts remaining)."),
  ).toBeVisible();

  await submitCode("482913");
  await expect(page.getByText("Pickup Confirmed")).toBeVisible();
  expect(api.bodyOf(`POST /shipments/${goods.id}/pickup`)).toMatchObject({
    sscc: goods.sscc,
    code: "482913",
    position: { latitude, longitude, accuracy_meters: 12 },
  });
});

test("the dock sees the remaining shelf life before it accepts the goods", async ({
  page,
  api,
  context,
}) => {
  // The signed-in company is the consignee of this shipment.
  const goods = shipment({
    owner_tenant_id: tenants.consignee,
    consignee_tenant_id: tenants.owner,
  });
  const { latitude, longitude } = goods.destination;
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude, longitude, accuracy: 9 });

  api
    .on("GET /shipments", list(goods))
    .on(`GET /telemetry/shipments/${goods.sscc}/incidents`, list())
    .on(
      `GET /telemetry/shipments/${goods.sscc}/thermal-exposure`,
      reducedExposure(),
    )
    .on(`POST /shipments/${goods.id}/delivery`, {
      ...goods,
      status: "DELIVERED",
    });
  await signIn(page, "dock", "/en/receive");

  await page.getByRole("textbox").fill(goods.sscc);
  await page.getByRole("button", { name: "Find Shipment" }).click();
  await expect(page.getByText("Shortened")).toBeVisible();
  await expect(page.getByText("12.08 h (3.36%)")).toBeVisible();

  await page.getByRole("button", { name: "Confirm Delivery" }).click();
  await expect(page.getByText("Delivery Confirmed")).toBeVisible();
  expect(api.bodyOf(`POST /shipments/${goods.id}/delivery`)).toMatchObject({
    sscc: goods.sscc,
    position: { latitude, longitude },
  });
});
