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

const labelsUrl = moduleUrl(await readFile("src/lib/portal/labels.ts", "utf8"));
const authUrl = moduleUrl(`
  import { createMiddleware } from ${JSON.stringify(import.meta.resolve("@tanstack/react-start"))};
  export const requireSupabaseAuth = createMiddleware({ type: "function" }).server(() => {
    throw new Error("These import tests must not execute authenticated actions");
  });
`);
const configUrl = moduleUrl(`
  export function getServerConfig() {
    throw new Error("These import tests must not access server configuration");
  }
`);

async function importServerFunctions(path) {
  const source = await readFile(path, "utf8");
  // Exercise module initialization with the installed Start runtime and Zod.
  // Only app dependencies are isolated; no handlers, credentials, or DB calls run.
  return import(
    moduleUrl(
      source.replace(/from (["'])([^"']+)\1/g, (_, quote, specifier) => {
        const resolved =
          {
            "@/lib/portal/labels": labelsUrl,
            "@/integrations/supabase/auth-middleware": authUrl,
            "@/lib/api/portal-auth.middleware": authUrl,
            "../config.server": configUrl,
          }[specifier] ?? import.meta.resolve(specifier);
        return `from ${JSON.stringify(resolved)}`;
      }),
    )
  );
}

test("admin actions initialize without crashing the admin route", async () => {
  const actions = await importServerFunctions("src/lib/api/admin.functions.ts");
  assert.deepEqual(Object.keys(actions).sort(), [
    "deleteMember",
    "editMember",
    "inviteMember",
    "reactivateMember",
    "suspendMember",
  ]);
  for (const action of Object.values(actions)) {
    assert.equal(typeof action, "function");
    assert.equal(action.method, "POST");
  }
});

test("registration and example actions initialize with the installed Start API", async () => {
  for (const [path, name] of [
    ["src/lib/api/auth.functions.ts", "checkEmailRegistered"],
    ["src/lib/api/example.functions.ts", "getGreeting"],
  ]) {
    const actions = await importServerFunctions(path);
    assert.equal(typeof actions[name], "function");
    assert.equal(actions[name].method, "POST");
  }
});
test("the authenticated password-code endpoint initializes with the installed Start API", async () => {
  const actions = await importServerFunctions("src/lib/api/account.functions.ts");
  assert.equal(typeof actions.requestPasswordVerificationCode, "function");
  assert.equal(actions.requestPasswordVerificationCode.method, "POST");
});

test("the mentor teaching endpoint initializes with the installed Start API", async () => {
  const actions = await importServerFunctions("src/lib/api/mentorship.functions.ts");
  assert.equal(typeof actions.getTeachingMaterials, "function");
  assert.equal(actions.getTeachingMaterials.method, "POST");
});
