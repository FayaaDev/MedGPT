import { runCli } from "./medgemma-2/extract";

await runCli(process.env.MEDJ_MEDGEMMA_MODEL, "MEDJ_MEDGEMMA_MODEL").catch(error => {
  console.error(error instanceof Error ? error.message : "Local extraction failed");
  process.exitCode = 1;
});
