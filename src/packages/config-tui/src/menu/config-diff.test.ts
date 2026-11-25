import { expect, test } from "bun:test";
import { buildConfigDiff } from "./config-diff";

test("diffs theme, profiles, provider fields and gateway/transport scalars", () => {
  const before = {
    tui: { theme: "edex" },
    providerProfiles: { advanced: "a", balanced: "b" },
    providers: {
      deepseek: {
        apiKeyEnv: "DEEPSEEK_API_KEY",
        apiKey: "sk-secret-value",
        models: ["deepseek-chat"],
        thinking: "disabled",
        baseUrl: "https://old.example",
        contextLimit: 64000,
        unknown: "keep-out",
      },
    },
    gateway: { port: 3000 },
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
        baseUrl: "https://new.example",
        contextLimit: 128000,
      },
    },
    gateway: { port: 3100 },
    transport: { maxOutputTokens: 8192 },
  };

  const diff = buildConfigDiff({ before, after });
  expect(diff).toContain("--- config.json");
  expect(diff).toContain('+tui.theme: "tokyo-night"');
  expect(diff).toContain('-tui.theme: "edex"');
  expect(diff).toContain('+providerProfiles.advanced: "x"');
  expect(diff).toContain('+providers.deepseek.models: ["deepseek-chat","deepseek-reasoner"]');
  expect(diff).toContain('+providers.deepseek.thinking: "enabled"');
  expect(diff).toContain('+providers.deepseek.baseUrl: "https://new.example"');
  expect(diff).toContain("+providers.deepseek.contextLimit: 128000");
  expect(diff).toContain("+gateway.port: 3100");
  expect(diff).toContain("+transport.maxOutputTokens: 8192");
  expect(diff).not.toContain("apiKey");
  expect(diff).not.toContain("sk-secret-value");
  expect(diff).not.toContain("unknown");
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
