import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMenuActions } from "./menu-actions";
import { publishRuntimeFile } from "./runtime-file";

const tempDirs: string[] = [];
afterEach(() => { while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true }); });

function sandbox(): string {
  const dir = mkdtempSync(join(tmpdir(), "atom-menu-actions-"));
  tempDirs.push(dir);
  mkdirSync(join(dir, ".atom"), { recursive: true });
  writeFileSync(join(dir, "config.json"), JSON.stringify({
    providers: {},
    gateway: { port: 3000 },
  }));
  return dir;
}

describe("MenuActions adapter", () => {
  test("validates workspaces and updates gateway port without losing config", () => {
    const dir = sandbox();
    const actions = createMenuActions(dir);
    expect(actions.hasConfig(dir)).toBe(true);
    expect(actions.validateWorkspace(dir)).toBeUndefined();
    expect(actions.validateWorkspace(join(dir, "missing"))).toContain("does not exist");

    actions.setGatewayPort(4123);
    expect(actions.gatewayPort).toBe(4123);
    expect(JSON.parse(readFileSync(join(dir, "config.json"), "utf8"))).toMatchObject({
      providers: {},
      gateway: { port: 4123 },
    });
    expect(statSync(join(dir, "config.json")).mode & 0o777).toBe(0o600);
  });

  test("port edits preserve unknown top-level and nested config fields", () => {
    const dir = sandbox();
    writeFileSync(join(dir, "config.json"), JSON.stringify({
      version: 2,
      customSection: { feature: "keep-me" },
      unknownTop: 7,
      tui: { theme: "nord", customTui: true },
      gateway: { port: 3000, clients: [], customGateway: { region: "local" } },
    }));
    const actions = createMenuActions(dir);
    actions.setGatewayPort(4321);

    const config = JSON.parse(readFileSync(join(dir, "config.json"), "utf8"));
    expect(config.gateway).toEqual({ port: 4321, clients: [], customGateway: { region: "local" } });
    expect(config.customSection).toEqual({ feature: "keep-me" });
    expect(config.unknownTop).toBe(7);
    expect(config.tui).toEqual({ theme: "nord", customTui: true });
    expect(statSync(join(dir, "config.json")).mode & 0o777).toBe(0o600);
    expect(() => actions.setGatewayPort(0)).toThrow("1 and 65535");
  });

  test("refuses to save a port when config.json is corrupt", () => {
    const dir = sandbox();
    writeFileSync(join(dir, "config.json"), "{not-json");
    const actions = createMenuActions(dir);
    expect(() => actions.setGatewayPort(4321)).toThrow("Invalid config.json");
    expect(readFileSync(join(dir, "config.json"), "utf8")).toBe("{not-json");
  });

  test("switches workspace with a normalized path and refreshes settings", () => {
    const first = sandbox();
    const second = sandbox();
    writeFileSync(join(second, "config.json"), JSON.stringify({
      providers: {}, gateway: { port: 4555 }, tui: { theme: "nord" },
    }));
    const actions = createMenuActions(first);
    expect(actions.setWorkspace(second)).toBe(second);
    expect(actions.hasConfig(second)).toBe(true);
    expect(actions.validateWorkspace(second)).toBeUndefined();
    expect(actions.refreshSettings()).toEqual({ theme: "nord", gatewayPort: 4555 });
    expect(() => actions.setWorkspace(join(second, "missing"))).toThrow("does not exist");
    expect(() => actions.setWorkspace("  ")).toThrow("required");
  });

  test("empty directories are read-only and never create config.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-menu-actions-empty-"));
    tempDirs.push(dir);
    const actions = createMenuActions(dir);
    expect(actions.theme).toBe("edex");
    expect(actions.gatewayPort).toBe(3000);
    expect(actions.hasConfig(dir)).toBe(false);
    expect(actions.coreStartTarget()).toEqual({ host: "127.0.0.1", port: 3100 });
    expect(actions.validateWorkspace(dir)).toBeUndefined();
    expect(actions.setWorkspace(dir)).toBe(dir);
    expect(existsSync(join(dir, "config.json"))).toBe(false);
  });

  test("exports and imports backups through existing backup functions", async () => {
    const source = sandbox();
    writeFileSync(join(source, ".env"), "TOKEN=test\n");
    const archive = join(source, "backup.atombak");
    const actions = createMenuActions(source);
    expect(await actions.exportBackup({ output: archive, password: "secret123" })).toContain("Exported");
    expect(existsSync(archive)).toBe(true);

    const target = sandbox();
    const targetActions = createMenuActions(target);
    const preview = await targetActions.previewImport({
      archive, envMode: "replace", password: "secret123",
    });
    expect(preview.previewId).toStartWith("import-");
    expect(preview.config).toMatchObject({ providers: {}, gateway: { port: 3000 } });
    expect(preview.envKeys).toEqual(["TOKEN"]);
    expect(preview.envAction).toBe("replaced");
    expect(await targetActions.importBackup({
      archive, envMode: "replace", password: "secret123", previewId: preview.previewId,
    })).toContain("Imported");
    expect(readFileSync(join(target, ".env"), "utf8")).toContain("TOKEN=test");
    expect(targetActions.validateBackupPassword("secret")).toBe("Password must be at least 8 characters");
    expect(targetActions.validateBackupPassword("secret123")).toBeUndefined();
    expect(await targetActions.inspectBackup(archive)).toEqual({ encrypted: true });
  });

  test("rejects a backup import when the target changed after preview", async () => {
    const source = sandbox();
    writeFileSync(join(source, ".env"), "TOKEN=test\n");
    const archive = join(source, "backup.atombak");
    const sourceActions = createMenuActions(source);
    await sourceActions.exportBackup({ output: archive, password: "secret123" });

    const target = sandbox();
    const targetActions = createMenuActions(target);
    const before = readFileSync(join(target, "config.json"), "utf8");
    const preview = await targetActions.previewImport({
      archive, envMode: "merge", password: "secret123",
    });
    writeFileSync(join(target, ".env"), "LATE=1\n");

    await expect(targetActions.importBackup({
      archive, envMode: "merge", password: "secret123", previewId: preview.previewId,
    })).rejects.toThrow("Archive or target changed; preview again");
    expect(readFileSync(join(target, "config.json"), "utf8")).toBe(before);
    expect(readFileSync(join(target, ".env"), "utf8")).toBe("LATE=1\n");
  });

  test("a new import preview expires the previous preview id", async () => {
    const source = sandbox();
    writeFileSync(join(source, ".env"), "TOKEN=test\n");
    const archive = join(source, "backup.atombak");
    await createMenuActions(source).exportBackup({ output: archive, password: "secret123" });

    const target = sandbox();
    const targetActions = createMenuActions(target);
    const first = await targetActions.previewImport({ archive, envMode: "merge", password: "secret123" });
    const second = await targetActions.previewImport({ archive, envMode: "merge", password: "secret123" });

    await expect(targetActions.importBackup({
      archive, envMode: "merge", password: "secret123", previewId: first.previewId,
    })).rejects.toThrow("Import preview expired; preview again");
    expect(await targetActions.importBackup({
      archive, envMode: "merge", password: "secret123", previewId: second.previewId,
    })).toContain("Imported");
  });

  test("reads the core target from the runtime file", async () => {
    const dir = sandbox();
    publishRuntimeFile(dir, "core", {
      url: "http://127.0.0.1:4321",
      token: "admin-token",
      instanceId: "core-test",
    });
    expect(await createMenuActions(dir).coreTarget()).toEqual({ host: "127.0.0.1", port: 4321 });
  });
});
