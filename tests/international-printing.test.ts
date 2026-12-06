import assert from "node:assert/strict";
import test from "node:test";
import { exactPrintJob } from "../src/host-contract.ts";
import { inspectPdfArtifact } from "../src/pdf-integrity.ts";
import { renderPdfArtifact } from "../src/pdf-renderer-core.ts";
import { CheckPrinterEngine } from "../src/engine.ts";
import { localize } from "../src/localization.ts";
import { dependencies } from "./test-helpers.ts";

test("Ghana corporate stock works end to end after mandatory guided calibration", () => {
  const engine = new CheckPrinterEngine(undefined, dependencies());
  const account = engine.createAccount({ name: "Operations", companyName: "Example Ghana Ltd", currency: "GHS", bankCountry: "GH", nextCheckNumber: 5001 });
  const payee = engine.createPayee({ name: "Accra Supplies" });
  const profile = engine.createCalibration({
    accountId: account.id,
    name: "Ghana corporate stock",
    printerKey: "printer-gh",
    layout: "SINGLE_CHEQUE",
    globalStockProfileId: "GH_CORPORATE_210X102",
  });

  const sample = engine.samplePlan(profile.id, profile.printerKey);
  assert.equal(sample.stockProfileId, "GH_CORPORATE_210X102");
  assert.ok(Math.abs(sample.pages[0].widthPt - 595.276) < 0.01);
  assert.ok(Math.abs(sample.pages[0].heightPt - 289.134) < 0.01);

  const draft = engine.createDraft({ accountId: account.id, payeeId: payee.id, issueDate: "2026-12-06", amountCents: 125_000, memo: "Invoice 42" });
  assert.throws(() => engine.markReady(draft.id, profile.id), (error: unknown) => error instanceof Error && error.message === "validation.calibrationConfirmation");
  engine.confirmGuidedCalibration(profile.id);
  engine.markReady(draft.id, profile.id);
  const queued = engine.queuePrint([draft.id], profile.id, profile.printerKey, profile.stockKey);
  const artifact = renderPdfArtifact(queued.plan, localize);
  const inspection = inspectPdfArtifact(artifact, queued.plan);
  assert.equal(inspection.exactLetter, false);
  assert.equal(inspection.exactPageSize, true);
  assert.equal(inspection.micrBandClear, true);

  const job = exactPrintJob(queued.plan, profile.printerKey, queued.planHash);
  assert.deepEqual(job.paper, {
    kind: "CUSTOM",
    widthPt: queued.plan.pages[0].widthPt,
    heightPt: queued.plan.pages[0].heightPt,
    stockProfileId: "GH_CORPORATE_210X102",
  });
});

test("global accounts reject a country or currency mismatch", () => {
  const engine = new CheckPrinterEngine(undefined, dependencies());
  const india = engine.createAccount({ name: "India", companyName: "Example India", currency: "INR", bankCountry: "IN", nextCheckNumber: 1 });
  assert.throws(() => engine.createCalibration({ accountId: india.id, name: "Wrong country", printerKey: "p", layout: "SINGLE_CHEQUE", globalStockProfileId: "GH_PERSONAL_179X73" }));
  assert.throws(() => engine.createAccount({ name: "Wrong currency", companyName: "Mismatch", currency: "CAD", bankCountry: "IN", nextCheckNumber: 1 }));
});
