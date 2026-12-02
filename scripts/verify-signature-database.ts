import { execFile, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import postgres from "postgres";
import { cleanupOwnedContainer, isolatedDockerEnvironment, resolveLocalDockerEndpoint } from "./lib/signature-test-docker";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const verificationId = randomUUID();
const container = `hub-signatures-test-${verificationId}`;
const password = randomBytes(24).toString("hex");
let pinnedHost: string;

async function docker(args: string[], extraEnv?: Record<string, string | undefined>) {
  if (!pinnedHost) throw new Error("The Docker endpoint has not been verified.");
  return exec("docker", ["--host", pinnedHost, ...args], {
    cwd: root, timeout: 120_000, maxBuffer: 2 * 1024 * 1024,
    env: { ...isolatedDockerEnvironment(process.env), ...extraEnv, NODE_ENV: process.env.NODE_ENV },
  });
}

async function main() {
  pinnedHost = await resolveLocalDockerEndpoint(process.env, async (context) =>
    (await exec("docker", ["context", "inspect", ...(context ? [context] : []), "--format", "{{.Endpoints.docker.Host}}"], {
      cwd: root, timeout: 10_000,
    })).stdout);
  const version = (await docker(["version", "--format", "{{.Server.Version}}"])).stdout.trim();
  if (!(Number(version.split(".")[0]) >= 28)) throw new Error("Docker 28 or newer is required for loopback isolation.");
  let launchAttempted = false;
  let sql: ReturnType<typeof postgres> | undefined;
  try {
    console.log("Starting a disposable loopback-only PostgreSQL container.");
    launchAttempted = true;
    await docker([
      "run", "--rm", "--detach", "--name", container,
      "--label", "com.marketing-hub.purpose=signature-database-test",
      "--label", `com.marketing-hub.verification-id=${verificationId}`,
      "--memory", "512m", "--cpus", "1",
      "--tmpfs", "/var/lib/postgresql/data:rw,noexec,nosuid,size=256m",
      "--publish", "127.0.0.1::5432",
      "--env", "POSTGRES_PASSWORD", "--env", "POSTGRES_DB=signature_proof",
      "postgres:17-alpine",
    ], { POSTGRES_PASSWORD: password });
    const published = (await docker(["port", container, "5432/tcp"])).stdout.trim();
    const port = /^127\.0\.0\.1:(\d+)$/.exec(published)?.[1];
    if (!port) throw new Error("The disposable database did not bind only to loopback.");
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        await docker(["exec", container, "pg_isready", "-h", "127.0.0.1", "-U", "postgres", "-d", "signature_proof"]);
        break;
      } catch {
        if (attempt === 29) throw new Error("The disposable database did not become ready.");
        await delay(500);
      }
    }
    const url = `postgres://postgres:${password}@127.0.0.1:${port}/signature_proof`;
    sql = postgres(url, { max: 1, connect_timeout: 10 });
    // Minimum shared-table contracts only. No application database or Supabase credentials are read.
    for (const statement of [
      "CREATE ROLE anon NOLOGIN",
      "CREATE ROLE authenticated NOLOGIN",
      "CREATE SCHEMA auth",
      "CREATE TABLE auth.users (id uuid PRIMARY KEY, email text)",
      "CREATE TABLE public.organizations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL)",
      "CREATE TABLE public.users (id uuid PRIMARY KEY REFERENCES auth.users(id), organization_id uuid NOT NULL REFERENCES public.organizations(id), role text NOT NULL DEFAULT 'MARKETING_USER', status text NOT NULL DEFAULT 'active')",
    ]) await sql.unsafe(statement);
    for (const migration of ["0083_signature_generator_foundation.sql", "0084_signature_catalog_kind_integrity.sql", "0085_signature_collaborator_imports.sql", "0086_signature_asset_maintenance_delete.sql", "0087_signature_collaborator_names.sql", "0088_signature_company_colors.sql", "0089_external_signature_requests.sql"]) {
      const source = await readFile(join(root, "drizzle", migration), "utf8");
      for (const statement of source.split("--> statement-breakpoint").map((part) => part.trim()).filter(Boolean)) {
        await sql.unsafe(statement);
      }
      console.log(`Applied ${migration} to the disposable database.`);
    }
    const require = createRequire(import.meta.url);
    const cli = join(dirname(require.resolve("vitest/package.json")), "vitest.mjs");
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, [
        cli, "run",
        "src/modules/signatures/db.integration.test.ts",
        "src/modules/signatures/collaborators.integration.test.ts",
        "src/modules/signatures/templates.integration.test.ts",
        "src/modules/signatures/generation.integration.test.ts",
      ], {
        cwd: root, stdio: "inherit", timeout: 60_000,
        env: { ...process.env, DATABASE_URL: url, SIGNATURES_TEST_DATABASE_URL: url },
      });
      child.on("error", reject);
      child.on("exit", (code) => code === 0 ? resolve() : reject(new Error("Signature database integration tests failed.")));
    });
  } finally {
    try {
      await sql?.end({ timeout: 5 });
    } finally {
      if (launchAttempted && await cleanupOwnedContainer(docker, container, verificationId)) {
        console.log("Removed only the disposable signature test container.");
      }
    }
  }
}

main().catch((error: unknown) => {
  // Never print the connection URL, generated password, child command environment, or raw driver error.
  console.error("Disposable signature database verification failed. Review the test output; no application database was used.");
  const message = error instanceof Error ? error.message : "Unknown verification error.";
  console.error(message.replaceAll(password, "[redacted]").replace(/postgres(?:ql)?:\/\/\S+/g, "[database-url]"));
  process.exitCode = 1;
});
