// The stack of this site, deployed by .github/workflows/alchemy.yml: the stage `prod` on each push
// to main, at rustorizer.tsx.md, and a stage `pr-<number>` on workers.dev for each pull request.
// State is in the Cloudflare account's state store. A run needs CLOUDFLARE_API_TOKEN and
// CLOUDFLARE_ACCOUNT_ID.
import * as Cloudflare from "@alchemy.run/cloudflare";
import { withRunRecord } from "@samebase/alchemy-kit/run-record";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";

export default Alchemy.Stack(
  "nicu-chiciuc/rustorizer-wasm",
  { providers: Cloudflare.providers(), state: withRunRecord(Cloudflare.state()) },
  Effect.gen(function* () {
    const { stage } = yield* Alchemy.Stack;
    // Static files only: build.sh writes dist/, and the engine runs in the visitor's browser.
    const site = yield* Cloudflare.Worker("Site", {
      name: stage === "prod" ? "rustorizer-wasm" : `rustorizer-wasm-${stage}`,
      domain: stage === "prod" ? "rustorizer.tsx.md" : undefined,
      assets: { directory: "./dist", notFoundHandling: "none" },
      compatibility: { date: "2026-11-01" },
    });

    return { url: site.url };
  }),
);
