// Runs only when a step of the overnight job fails: leaves a report so /admin lists the failure.
import { put } from "@vercel/blob";

const run = process.env.GITHUB_RUN_ID || "local";
const at = new Date().toISOString();
await put(
  `jobs/${at.replace(/[:.]/g, "-")}-${run}-failed.json`,
  JSON.stringify({
    run,
    url: process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${run}` : null,
    at,
    failed: true,
    step: process.env.FAILED_STEP || null,
    results: [],
  }),
  { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", ttlDays: 7 },
);
console.log("failure report written");
