import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const state = {
  allowed: true,
  confirmed: true,
  sent: [],
  generated: [],
  recipient: "member@example.org",
  providerStatus: 201,
  known: true,
};
globalThis.portalDeliveryTest = {
  config: {
    brevoApiKey: "test-only-key",
    brevoSenderEmail: "portal@example.org",
    brevoSenderName: "Beyond Medicine",
    portalUrl: "https://beyond-medicine.org",
    notificationSecret: "test-only-rate-secret",
  },
  admin: {
    rpc: async (name, args) => {
      if (name === "portal_claim_password_recovery") {
        assert.equal(args._email, "member@example.org");
        assert.match(args._email_key, /^[a-f0-9]{64}$/);
        assert.match(args._ip_key, /^[a-f0-9]{64}$/);
        return { data: state.known ? "current-user" : null, error: null };
      }
      assert.equal(name, "portal_claim_password_code");
      assert.deepEqual(args, { _user: "current-user" });
      return { data: state.allowed, error: null };
    },
    auth: {
      admin: {
        getUserById: async (id) => {
          assert.equal(id, "current-user");
          return {
            data: {
              user: {
                id,
                email: state.recipient,
                email_confirmed_at: state.confirmed ? "2026-12-29" : null,
              },
            },
            error: null,
          };
        },
        generateLink: async (options) => {
          state.generated.push(options);
          return {
            data: { user: { id: "current-user" }, properties: { email_otp: "12345678" } },
            error: null,
          };
        },
      },
    },
  },
};
const source = (await readFile("src/lib/portal/account-security.server.ts", "utf8"))
  .replace(
    /import \{ supabaseAdmin \} from [^;]+;/,
    "const supabaseAdmin = globalThis.portalDeliveryTest.admin;",
  )
  .replace(
    /import \{ getServerConfig \} from [^;]+;/,
    "const getServerConfig = () => globalThis.portalDeliveryTest.config;",
  );
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { deliverPasswordVerificationCode, requestPasswordResetForEmail } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
);

async function withProvider(callback) {
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    state.sent.push(JSON.parse(options.body));
    return {
      ok: state.providerStatus >= 200 && state.providerStatus < 300,
      status: state.providerStatus,
    };
  };
  try {
    await callback();
  } finally {
    globalThis.fetch = previous;
  }
}
test("password OTP delivery uses the authenticated account email and returns no code", async () =>
  withProvider(async () => {
    assert.deepEqual(await deliverPasswordVerificationCode("current-user"), { sent: true });
    assert.deepEqual(state.generated[0], {
      type: "recovery",
      email: "member@example.org",
      options: { redirectTo: "https://beyond-medicine.org/portal/settings" },
    });
    assert.deepEqual(state.sent[0].to, [{ email: "member@example.org" }]);
    assert(state.sent[0].textContent.includes("12345678"));
  }));
test("throttled or unconfirmed accounts cannot generate or send a code", async () =>
  withProvider(async () => {
    state.sent.length = 0;
    state.generated.length = 0;
    state.allowed = false;
    await assert.rejects(deliverPasswordVerificationCode("current-user"), /wait one minute/);
    state.allowed = true;
    state.confirmed = false;
    await assert.rejects(deliverPasswordVerificationCode("current-user"), /Confirm your email/);
    state.confirmed = true;
    assert.equal(state.sent.length, 0);
    assert.equal(state.generated.length, 0);
  }));
test("provider failures are surfaced without reporting a successful send", async () =>
  withProvider(async () => {
    const previousLog = console.error;
    const logs = [];
    console.error = (...args) => logs.push(args);
    try {
      state.providerStatus = 401;
      await assert.rejects(
        deliverPasswordVerificationCode("current-user"),
        /temporarily unavailable/,
      );
      state.providerStatus = 503;
      await assert.rejects(deliverPasswordVerificationCode("current-user"), /Could not send/);
      assert.deepEqual(logs, [
        ["Brevo rejected a password verification email.", { status: 401 }],
        ["Brevo rejected a password verification email.", { status: 503 }],
      ]);
    } finally {
      state.providerStatus = 201;
      console.error = previousLog;
    }
  }));

test("public reset requests return the same response for known, unknown and throttled accounts", async () =>
  withProvider(async () => {
    state.sent.length = 0;
    state.generated.length = 0;
    state.known = true;
    assert.deepEqual(await requestPasswordResetForEmail(" MEMBER@example.org ", "127.0.0.1"), {
      accepted: true,
    });
    assert.equal(state.sent.length, 1);
    state.known = false;
    state.sent.length = 0;
    assert.deepEqual(await requestPasswordResetForEmail("member@example.org", "127.0.0.1"), {
      accepted: true,
    });
    assert.equal(state.sent.length, 0);
    state.known = true;
    state.allowed = false;
    const log = console.error;
    console.error = () => {};
    try {
      assert.deepEqual(await requestPasswordResetForEmail("member@example.org", "127.0.0.1"), {
        accepted: true,
      });
    } finally {
      console.error = log;
      state.allowed = true;
    }
    assert.equal(state.sent.length, 0);
  }));
