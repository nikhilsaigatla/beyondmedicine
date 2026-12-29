import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

async function importTs(path, replace = (source) => source) {
  const { outputText } = ts.transpileModule(replace(await readFile(path, "utf8")), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const avatar = await importTs("src/lib/portal/profile-avatar.ts");
test("provider and malformed portraits are filtered while portal uploads remain visible", () => {
  for (const value of [
    null,
    "",
    "/images/google.jpg",
    "https://lh3.googleusercontent.com/photo",
    "https://example.org/avatar.png",
    "javascript:alert(1)",
    "https://example.org/storage/v1/object/public/leadership-photos/profiles/not-a-user/image.png",
  ])
    assert.equal(avatar.getProfileAvatarUrl(value), undefined);
  const chosen =
    "https://example.supabase.co/storage/v1/object/public/leadership-photos/profiles/10000000-0000-4000-8000-000000000001/photo.png";
  assert.equal(avatar.getProfileAvatarUrl(chosen), chosen);
});

const calls = [];
let failure = null;
let confirmed = true;
let verifiedId = "account-one";
globalThis.portalSecurityTestClient = {
  auth: {
    getSession: async () => ({
      data: { session: { access_token: "test-only-session-token" } },
      error: null,
    }),
    getUser: async () => ({
      data: {
        user: {
          id: "account-one",
          email: "member@example.org",
          email_confirmed_at: confirmed ? "2026-12-29" : null,
        },
      },
      error: null,
    }),
    verifyOtp: async (data) => {
      calls.push(["verifyOtp", data]);
      return { data: { user: { id: verifiedId } }, error: failure };
    },
    updateUser: async (data) => {
      calls.push(["updateUser", data]);
      return { error: failure };
    },
    linkIdentity: async (data) => {
      calls.push(["linkIdentity", data]);
      return { error: failure };
    },
  },
};
globalThis.portalRequestCodeTest = async (options) => {
  calls.push(["requestPasswordVerificationCode", options]);
  if (failure) throw failure;
  return { sent: true };
};
const security = await importTs("src/lib/portal/account-security.ts", (source) =>
  source
    .replace(
      /import \{ requestPasswordVerificationCode \} from [^;]+;/,
      "const requestPasswordVerificationCode = globalThis.portalRequestCodeTest;",
    )
    .replace(
      /import \{ supabase \} from [^;]+;/,
      "const supabase = globalThis.portalSecurityTestClient;",
    ),
);
test("password changes validate the emailed recovery code before updating the password", async () => {
  calls.length = 0;
  await security.sendPasswordVerificationCode("https://beyond-medicine.org");
  await security.saveVerifiedPassword("new-password", "new-password", " 12345678 ");
  assert.deepEqual(calls, [
    [
      "requestPasswordVerificationCode",
      { headers: { Authorization: "Bearer test-only-session-token" } },
    ],
    ["verifyOtp", { email: "member@example.org", token: "12345678", type: "recovery" }],
    ["updateUser", { password: "new-password" }],
  ]);
});
test("invalid password input never submits an update and unconfirmed addresses cannot request codes", async () => {
  calls.length = 0;
  for (const args of [
    ["short", "short", "123456"],
    ["new-password", "different-password", "123456"],
    ["new-password", "new-password", ""],
    ["new-password", "new-password", "abcdef"],
  ])
    await assert.rejects(security.saveVerifiedPassword(...args));
  confirmed = false;
  await assert.rejects(
    security.sendPasswordVerificationCode("https://beyond-medicine.org"),
    /Confirm your email/,
  );
  confirmed = true;
  assert.equal(calls.length, 0);
});
test("authentication errors are surfaced and Google linking preserves the account destination", async () => {
  failure = new Error("Code expired");
  calls.length = 0;
  await assert.rejects(
    security.saveVerifiedPassword("new-password", "new-password", "123456"),
    /Code expired/,
  );
  assert(!calls.some(([method]) => method === "updateUser"));
  await assert.rejects(
    security.sendPasswordVerificationCode("https://beyond-medicine.org"),
    /Code expired/,
  );
  failure = null;
  calls.length = 0;
  await security.connectGoogleAccount("https://beyond-medicine.org");
  assert.deepEqual(calls, [
    [
      "linkIdentity",
      {
        provider: "google",
        options: {
          redirectTo: "https://beyond-medicine.org/portal/settings",
          queryParams: { prompt: "select_account" },
        },
      },
    ],
  ]);
});
test("a verified code for a different account cannot change a password", async () => {
  calls.length = 0;
  verifiedId = "another-account";
  await assert.rejects(
    security.saveVerifiedPassword("new-password", "new-password", "12345678"),
    /different account/,
  );
  assert(!calls.some(([method]) => method === "updateUser"));
  verifiedId = "account-one";
});
