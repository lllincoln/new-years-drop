import { defineConfig } from "cf/config";

export default defineConfig({
  worker: { name: "new-years-drop", compatibilityDate: "2026-12-30", domains: ["newyearsdrop.labs.lincolnmaxwell.com"] },
});
