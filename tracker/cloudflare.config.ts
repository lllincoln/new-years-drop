import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "new-years-drop-picks",
    entrypoint,
    compatibilityDate: "2026-12-30",
    workersDev: false,
    env: { PICKS: bindings.analyticsEngineDataset({ name: "new_years_drop_picks" }) },
    // The counter answers here and the site answers everywhere else.
    triggers: [triggers.fetch({ pattern: "newyearsdrop.labs.lincolnmaxwell.com/pick", zone: "lincolnmaxwell.com" })],
  },
});
