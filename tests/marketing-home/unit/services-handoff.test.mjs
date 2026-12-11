// The services pages' handoff from decodemyitem.com (assets/js/ia-services.js): which query parameters are read, which are dropped,
// and that a serial number never survives into the address, a link or Stripe's client_reference_id. Static checks only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const s = require("../../../assets/js/ia-services.js");

test("only the accepted parameters are read; a serial number or any other parameter is dropped", () => {
  const handoff = s.readHandoff("?service=full_claim_report&brand=Goodman&model=GSX140361&category=Air%20conditioner&result_id=3f2a9c1e-8b7d-4c1a-9f0e-1a2b3c4d5e6f&result_status=resolved&placement=rcv-calculator&source=decodemyitem&serial=1806123456&sn=X1&serial_number=Y2");
  assert.deepEqual(handoff, {
    service: "full_claim_report", brand: "Goodman", model: "GSX140361", category: "Air conditioner",
    result_id: "3f2a9c1e-8b7d-4c1a-9f0e-1a2b3c4d5e6f", result_status: "resolved", placement: "rcv-calculator", source: "decodemyitem"
  });
  assert.doesNotMatch(s.cleanSearch(handoff), /serial|sn=|1806123456/);
});

test("values that fail their check are dropped: unknown services and statuses, URLs, emails, markup and over-long text", () => {
  const handoff = s.readHandoff("?service=free&result_status=paid&brand=%3Cscript%3E&model=a%40b.com&category=https%3A%2F%2Fevil.test&placement=Result%20Decoder&source=" + "x".repeat(41) + "&result_id=12");
  assert.deepEqual(handoff, {});
});

test("pay buttons stay hidden until a buy.stripe.com Payment Link is set", () => {
  for (const service of ["age_verification", "lkq_pricing", "full_claim_report", "lkq_bundle"]) {
    assert.equal(s.stripeLink(service), "", service);
    assert.equal(s.payUrl(service, { placement: "result-decoder" }), "");
  }
  assert.equal(s.stripeLink("professional"), "");
});

test("the item label names brand, category and model only", () => {
  assert.equal(s.itemLabel({ brand: "Goodman", category: "Air conditioner", model: "GSX140361" }), "Goodman Air conditioner (GSX140361)");
  assert.equal(s.itemLabel({}), "");
});
