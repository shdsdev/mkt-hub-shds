import "dotenv/config";
import { processNextSignatureItem } from "../src/modules/signatures/worker";

async function main() {
  const results: string[] = [];
  for (;;) {
    const result = await processNextSignatureItem();
    results.push(result);
    if (result === "idle") break;
  }
  console.log(JSON.stringify({ results }));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
