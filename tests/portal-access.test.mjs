import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

function moduleUrl(source) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
}
const runtime = import.meta.resolve("@tanstack/react-start");
const verifier = moduleUrl(
  `import { createMiddleware } from ${JSON.stringify(runtime)}; export const requireSupabaseAuth=createMiddleware({type:'function'}).server(()=>{throw new Error('Server verification is not invoked by these client tests')});`,
);
let session = { access_token: "test-access-token" };
let sessionError = null;
globalThis.portalAccessClient = {
  auth: { getSession: async () => ({ data: { session }, error: sessionError }) },
};
let middlewareSource = await readFile("src/lib/api/portal-auth.middleware.ts", "utf8");
middlewareSource = middlewareSource
  .replace('"@tanstack/react-start"', JSON.stringify(runtime))
  .replace('"@/integrations/supabase/auth-middleware"', JSON.stringify(verifier))
  .replace(
    'await import("@/integrations/supabase/client")',
    "({supabase:globalThis.portalAccessClient})",
  );
const { requireSupabaseAuth } = await import(moduleUrl(middlewareSource));
test("authenticated RPCs attach the current access token and retain server verification", async () => {
  let received;
  await requireSupabaseAuth.options.client({
    next: async (options) => {
      received = options;
    },
  });
  assert.equal(received.headers.get("authorization"), "Bearer test-access-token");
  assert.equal(typeof requireSupabaseAuth.options.middleware[0].options.server, "function");
});
test("signed-out and failed sessions stop an authenticated RPC before network execution", async () => {
  let called = false;
  session = null;
  await assert.rejects(
    requireSupabaseAuth.options.client({
      next: async () => {
        called = true;
      },
    }),
    /Sign in/,
  );
  sessionError = new Error("Session unavailable");
  await assert.rejects(
    requireSupabaseAuth.options.client({
      next: async () => {
        called = true;
      },
    }),
    /Session unavailable/,
  );
  assert.equal(called, false);
  session = { access_token: "test-access-token" };
  sessionError = null;
});

const state = {
  active: true,
  lookupError: false,
  roles: { actor: ["officer"], member: ["member"], executive: ["executive"], peer: ["officer"] },
};
globalThis.portalAccessAdmin = {
  rpc: async () => ({ data: state.active, error: null }),
  from: (table) => ({
    select: () => ({
      eq: async (_, user) => ({
        data: table === "user_roles" ? (state.roles[user] || []).map((role) => ({ role })) : [],
        error: state.lookupError ? new Error("Lookup failed") : null,
      }),
    }),
  }),
};
const labels = moduleUrl(await readFile("src/lib/portal/labels.ts", "utf8"));
let adminSource = await readFile("src/lib/api/admin.functions.ts", "utf8");
adminSource = adminSource
  .replace('"@tanstack/react-start"', JSON.stringify(runtime))
  .replace('"zod"', JSON.stringify(import.meta.resolve("zod")))
  .replace('"@/lib/api/portal-auth.middleware"', JSON.stringify(verifier))
  .replace('"@/lib/portal/labels"', JSON.stringify(labels))
  .replaceAll(
    'await import("@/integrations/supabase/client.server")',
    "({supabaseAdmin:globalThis.portalAccessAdmin})",
  );
const { assertCanActOn } = await import(moduleUrl(adminSource + "\nexport { assertCanActOn };"));
test("officer account actions obey rank, self-action, active-account and lookup checks", async () => {
  assert.deepEqual(await assertCanActOn("actor", "member", 60), { actorRank: 60, targetRank: 10 });
  await assert.rejects(assertCanActOn("actor", "actor", 60), /own account/);
  await assert.rejects(assertCanActOn("actor", "peer", 60), /equal or higher/);
  await assert.rejects(assertCanActOn("actor", "executive", 60), /equal or higher/);
  await assert.rejects(assertCanActOn("actor", "member", 100), /permission/);
  state.active = false;
  await assert.rejects(assertCanActOn("actor", "member", 60), /active, approved officer/);
  state.active = true;
  state.lookupError = true;
  await assert.rejects(assertCanActOn("actor", "member", 60), /Could not verify/);
  state.lookupError = false;
});
