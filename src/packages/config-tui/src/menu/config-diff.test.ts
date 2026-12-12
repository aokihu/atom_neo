import { expect, test } from "bun:test";
import { buildConfigDiff, redactDiagnosticText, sanitizeBaseUrl } from "./config-diff";

test("diffs theme, profiles, provider fields and gateway/transport scalars", () => {
  const before = {
    tui: { theme: "edex" },
    providerProfiles: { advanced: "a", balanced: "b" },
    providers: {
      deepseek: {
        apiKeyEnv: "sk-inline-secret",
        apiKey: "sk-secret-value",
        models: ["deepseek-chat"],
        thinking: "disabled",
        baseUrl: "https://user:pass@old.example/path?token=old-secret#frag",
        contextLimit: 64000,
        unknown: "keep-out",
      },
    },
    gateway: { port: 3000, clients: [] },
    decisionMode: { prediction: "legacy", postConversation: "legacy", continuation: "rules" },
    transport: { maxOutputTokens: 4096 },
  };
  const after = {
    ...before,
    tui: { theme: "tokyo-night" },
    providerProfiles: { advanced: "x", balanced: "b" },
    providers: {
      deepseek: {
        ...before.providers.deepseek,
        models: ["deepseek-chat", "deepseek-reasoner"],
        thinking: "enabled",
        baseUrl: "https://user:pass@new.example/path?token=new-secret#frag",
        contextLimit: 128000,
        apiKeyEnv: "$DEEPSEEK_API_KEY",
      },
    },
    gateway: {
      port: 3100,
      clients: [{
        id: "bot",
        package: { id: "telegram-bot", version: "0.1.0" },
        stdio: "ignore",
        credentials: { token: "ATOM_CLIENT_BOT_TOKEN" },
        clientArgs: { webhook: "https://hook.example/?secret=1" },
      }],
    },
    decisionMode: { prediction: "jev", postConversation: "legacy", continuation: "jev" },
    transport: { maxOutputTokens: 8192 },
  };

  const diff = buildConfigDiff({ before, after });
  expect(diff).toContain("--- config.json");
  expect(diff).toContain('+tui.theme: "tokyo-night"');
  expect(diff).toContain('-tui.theme: "edex"');
  expect(diff).toContain('+providerProfiles.advanced: "x"');
  expect(diff).toContain('+providers.deepseek.models: ["deepseek-chat","deepseek-reasoner"]');
  expect(diff).toContain('+providers.deepseek.thinking: "enabled"');
  expect(diff).toContain('+providers.deepseek.baseUrl: "https://new.example/path"');
  expect(diff).toContain("+providers.deepseek.contextLimit: 128000");
  expect(diff).toContain('-providers.deepseek.apiKeyEnv: "[redacted]"');
  expect(diff).toContain('+providers.deepseek.apiKeyEnv: "$DEEPSEEK_API_KEY"');
  expect(diff).not.toContain("sk-inline-secret");
  expect(diff).toContain("+gateway.port: 3100");
  expect(diff).toContain('+gateway.clients.bot.source: "telegram-bot@0.1.0"');
  expect(diff).toContain('+gateway.clients.bot.stdio: "ignore"');
  expect(diff).toContain('+decisionMode.prediction: "jev"');
  expect(diff).toContain('+decisionMode.continuation: "jev"');
  expect(diff).toContain("+transport.maxOutputTokens: 8192");
  expect(diff).not.toContain("user:pass");
  expect(diff).not.toContain("old-secret");
  expect(diff).not.toContain("new-secret");
  expect(diff).not.toContain("ATOM_CLIENT_BOT_TOKEN");
  expect(diff).not.toContain("secret=1");
  expect(diff).not.toContain("sk-secret-value");
  expect(diff).not.toContain("unknown");
});

test("baseUrl sanitization strips credentials, query and fragment", () => {
  expect(sanitizeBaseUrl("https://user:pass@host/path?token=secret#frag"))
    .toBe("https://host/path");
  expect(sanitizeBaseUrl("https://host")).toBe("https://host");
  expect(sanitizeBaseUrl("not a url?token=secret#frag")).toBe("not a url");
  expect(sanitizeBaseUrl("host/path?token=secret")).toBe("host/path");
});

test("diagnostic redaction masks secret values and URL query tokens", () => {
  const redacted = redactDiagnosticText([
    "Authorization: Bearer bearer-secret",
    '{"token":"json-secret","apiKey":"sk-secret","password":"pw-secret"}',
    "OPENAI_API_KEY=env-secret",
    "endpoint https://user:pass@host/path?token=url-secret#frag",
  ].join("\n"));

  expect(redacted).toContain("Authorization: [redacted]");
  expect(redacted).toContain("endpoint https://host/path");
  for (const secret of ["bearer-secret", "json-secret", "sk-secret", "pw-secret", "env-secret", "url-secret", "user:pass", "frag"]) {
    expect(redacted).not.toContain(secret);
  }
});

test("no changes produce an empty diff", () => {
  const config = {
    tui: { theme: "edex" },
    providers: { deepseek: { models: ["a"], thinking: "disabled" } },
    gateway: { port: 3000 },
  };
  expect(buildConfigDiff({ before: config, after: structuredClone(config) })).toBe("");
});

test("env diff exposes key names only, never values", () => {
  const diff = buildConfigDiff({
    before: {},
    after: {},
    envBeforeKeys: ["OLD_KEY"],
    envAfterKeys: ["OLD_KEY", "NEW_KEY"],
  });
  expect(diff).toContain("config.json + .env (keys only)");
  expect(diff).toContain("+env.NEW_KEY");
  expect(diff).toContain(" env.OLD_KEY");
  expect(diff).not.toContain("=");
  expect(diff).not.toContain("secret");
});

test("removed env keys show as deletions", () => {
  const diff = buildConfigDiff({
    before: {},
    after: {},
    envBeforeKeys: ["A", "B"],
    envAfterKeys: ["B"],
  });
  expect(diff).toContain("-env.A");
  expect(diff).toContain(" env.B");
});
