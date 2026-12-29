import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const calls = [];
let error = null;
globalThis.portalRecoveryTest = {
  request: async (options) => {
    calls.push(["request", options]);
    return { accepted: true };
  },
  supabase: {
    auth: {
      verifyOtp: async (options) => {
        calls.push(["verify", options]);
        return { data: { user: { email: "member@example.org" } }, error };
      },
      updateUser: async (options) => {
        calls.push(["update", options]);
        return { error: null };
      },
      signOut: async (options) => {
        calls.push(["signOut", options]);
        return { error: null };
      },
    },
  },
};
const source = (await readFile("src/lib/portal/password-recovery.ts", "utf8"))
  .replace(
    /import \{ supabase \} from [^;]+;/,
    "const supabase=globalThis.portalRecoveryTest.supabase;",
  )
  .replace(
    /import \{ requestPublicPasswordReset \} from [^;]+;/,
    "const requestPublicPasswordReset=globalThis.portalRecoveryTest.request;",
  );
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const recovery = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
);
test("login password reset needs no current session and verifies the code before changing the password", async () => {
  await recovery.sendLoginPasswordReset(" MEMBER@example.org ");
  await recovery.finishLoginPasswordReset(
    " MEMBER@example.org ",
    " 12345678 ",
    "new-password",
    "new-password",
  );
  assert.deepEqual(calls, [
    ["request", { data: { email: "member@example.org" } }],
    ["verify", { email: "member@example.org", token: "12345678", type: "recovery" }],
    ["update", { password: "new-password" }],
    ["signOut", { scope: "local" }],
  ]);
});
test("invalid passwords and expired codes never update a login password", async () => {
  calls.length = 0;
  await assert.rejects(
    recovery.finishLoginPasswordReset("member@example.org", "12345678", "short", "short"),
  );
  await assert.rejects(
    recovery.finishLoginPasswordReset("member@example.org", "12345678", "new-password", "mismatch"),
  );
  await assert.rejects(
    recovery.finishLoginPasswordReset(
      "member@example.org",
      "wrong",
      "new-password",
      "new-password",
    ),
  );
  assert.equal(calls.length, 0);
  error = new Error("Code expired");
  await assert.rejects(
    recovery.finishLoginPasswordReset(
      "member@example.org",
      "12345678",
      "new-password",
      "new-password",
    ),
    /Code expired/,
  );
  assert.equal(calls.filter(([name]) => name === "update").length, 0);
  error = null;
});
