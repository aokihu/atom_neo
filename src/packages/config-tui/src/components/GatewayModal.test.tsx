import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer } from "@opentui/core/testing";
import { ThemeProvider } from "@atom-neo/tui-kit";
import { listInstances, upsertInstance } from "@atom-neo/shared";
import { GatewayModal } from "./GatewayModal";
import type { GatewayInstanceActions, GatewayInstanceStatus } from "../gateway-status";
import type { GatewayInstanceFields } from "../gateway-instance-form";

const cleanup: Array<() => void | Promise<void>> = [];

afterEach(async () => {
  while (cleanup.length > 0) await cleanup.pop()!();
});

function makeSandbox(): { dir: string } {
  const dir = mkdtempSync(join(tmpdir(), "atom-gateway-modal-"));
  mkdirSync(join(dir, ".atom"), { recursive: true });
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  return { dir };
}

function writeRuntime(dir: string, url: string): void {
  writeFileSync(
    join(dir, ".atom", "gateway-runtime.json"),
    JSON.stringify({ url, token: "admin-token", instanceId: "gateway-1" }),
  );
}

function status(overrides: Partial<GatewayInstanceStatus> = {}): GatewayInstanceStatus {
  return {
    id: "alpha",
    platform: "darwin-arm64",
    source: { type: "package", id: "echo-bot", version: "1.2.3" },
    running: true,
    desired: true,
    state: "running",
    port: 7001,
    diagnostics: [
      { at: "2026-11-15T00:00:00.000Z", stage: "process", level: "info", message: "started" },
      { at: "2026-11-15T00:00:01.000Z", stage: "platform", level: "error", message: "platform check failed" },
    ],
    config: {
      mode: { label: "Mode", type: "string", enum: ["longpoll", "webhook"], default: "longpoll" },
      "webhook-url": { label: "Webhook URL", type: "string" },
      "bot-token": { label: "Bot Token", type: "string", required: true, secret: true },
    },
    clientArgs: { mode: "longpoll", "webhook-url": "https://old.example/hook" },
    secretFields: ["bot-token"],
    stdio: "inherit",
    ...overrides,
  };
}

function startServer(handler: (request: Request) => Response | Promise<Response>) {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: handler });
  cleanup.push(() => new Promise<void>((resolve) => { server.stop(true); resolve(); }));
  return server;
}

const exampleCatalog = {
  list: async () => [{ id: "sample", name: "Sample Client", version: "1.0.0" }],
  install: async () => "installed",
};

async function mountModal(sandbox: string, gatewayActions: GatewayInstanceActions = { catalog: exampleCatalog }, options: {
  onWorkspaceRequested?: () => void;
} = {}) {
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width: 110, height: 40 });
  const root = createRoot(setup.renderer);
  let backs = 0;

  await act(async () => root.render(
    <ThemeProvider theme="edex">
      <GatewayModal
        sandbox={sandbox}
        port={3100}
        gatewayActions={gatewayActions}
        onWorkspaceRequested={options.onWorkspaceRequested}
        onBack={() => { backs += 1; }}
      />
    </ThemeProvider>,
  ));
  await settle();

  async function settle() {
    for (let i = 0; i < 8; i += 1) {
      await act(async () => { await Bun.sleep(10); });
      await setup.renderOnce();
    }
  }

  const press = async (...keys: string[]) => {
    for (const key of keys) {
      await act(async () => setup.mockInput.pressKey(key));
      await setup.renderOnce();
    }
  };
  const pressShift = async (key: string) => {
    await act(async () => setup.mockInput.pressKey(key, { shift: true }));
    await setup.renderOnce();
  };
  const type = async (value: string) => {
    await act(async () => setup.mockInput.pasteBracketedText(value));
    await setup.renderOnce();
  };

  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    reactEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  return {
    press,
    pressShift,
    type,
    settle,
    frame: setup.captureCharFrame,
    backs: () => backs,
  };
}

test("normal mode shows catalog installation and explains how to enable developer tools", async () => {
  const { dir } = makeSandbox();
  const modal = await mountModal(dir);

  const frame = modal.frame();
  expect(frame).toContain("Gateway Clients");
  expect(frame).toContain("OFFLINE — config-only entries remain editable");
  expect(frame).toContain("Install client package");
  expect(frame).toContain("Load client directory · Dev");
  expect(frame).toContain("Export client package · Dev");
  await modal.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(modal.frame()).toContain("ATOM_GATEWAY_DEV=1 atom menu");
  await modal.press("RETURN", "ESCAPE", "ARROW_DOWN", "RETURN");
  expect(modal.frame()).toContain("ATOM_GATEWAY_DEV=1 atom menu");
  expect(modal.frame()).not.toContain("Client directory to export");
});

test("admin errors show the failure without claiming the Gateway is offline", async () => {
  const { dir } = makeSandbox();
  const server = startServer(() => Response.json({ error: "boom" }, { status: 500 }));
  writeRuntime(dir, server.url.toString());

  const modal = await mountModal(dir);
  expect(modal.frame()).toContain("Gateway status failed (500)");
  expect(modal.frame()).toContain("Unable to load Gateway status.");
  expect(modal.frame()).not.toContain("OFFLINE");
  expect(modal.frame()).toContain("Install client package");
});

test("lists supervisor source/state/platform and shows reload failures", async () => {
  const { dir } = makeSandbox();
  const requested: string[] = [];
  let reloadBody: unknown;
  const server = startServer(async (request) => {
    requested.push(new URL(request.url).pathname);
    if (request.method === "POST") {
      reloadBody = await request.json();
      return Response.json({
        results: [{ id: "alpha", ok: false, error: "reload failed: bad clientArgs" }],
      }, { status: 400 });
    }
    return Response.json({ clients: [status()] });
  });
  writeRuntime(dir, server.url.toString());

  const modal = await mountModal(dir);
  expect(modal.frame()).toContain("alpha");
  expect(modal.frame()).toContain("running · darwin-arm64 · port 7001");
  expect(modal.frame()).toContain("bot@1.2.3");
  expect(modal.frame()).toContain("check failed");
  expect(modal.frame()).not.toContain("bot-token");

  await modal.press("RETURN");
  expect(modal.frame()).toContain("alpha");
  expect(modal.frame()).toContain("Reload");
  expect(modal.frame()).toContain("Check platform credentials");
  expect(modal.frame()).toContain("Edit configuration");
  expect(modal.frame()).not.toContain("Client directory to export");

  await modal.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("reload failed: bad clientArgs");
  expect(reloadBody).toEqual({ action: "reload", clientId: "alpha" });
  expect(requested.filter(path => path === "/admin/clients")).toHaveLength(2);
});

test("check and logs keep local events, client checks, and delivery stages distinct", async () => {
  const { dir } = makeSandbox();
  let diagnosticsReads = 0;
  const server = startServer((request) => {
    const path = new URL(request.url).pathname;
    if (path.endsWith("/diagnostics")) {
      diagnosticsReads += 1;
      return Response.json({
        id: "alpha",
        state: "running",
        events: [
          { at: "2026-11-15T00:00:00.000Z", stage: "process", level: "info", message: "started" },
          { at: "2026-11-15T00:00:01.000Z", stage: "delivery", level: "warn", message: "retrying delivery" },
        ],
        client: {
          status: "ok",
          checks: [{ name: "telegram-api", ok: true, detail: "reachable" }],
        },
      });
    }
    return Response.json({ clients: [status({ source: { type: "directory", directory: "/clients/alpha" } })] });
  });
  writeRuntime(dir, server.url.toString());

  const modal = await mountModal(dir);
  await modal.press("RETURN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await modal.settle();

  expect(modal.frame()).toContain("Gateway Clients / Client check");
  expect(modal.frame()).toContain("Client check: ok");
  expect(modal.frame()).toContain("telegram-api");
  expect(modal.frame()).toContain("process");
  expect(modal.frame()).toContain("delivery: retrying delivery");
  expect(modal.frame()).toContain("2 local event(s)");

  await modal.press("ESCAPE");
  await modal.settle();
  await modal.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await modal.settle();

  expect(modal.frame()).toContain("Gateway Clients / Diagnostics");
  expect(modal.frame()).toContain("delivery: retrying delivery");
  expect(diagnosticsReads).toBe(2);
});

test("diagnostics render the full event stream in a scrollable code view", async () => {
  const { dir } = makeSandbox();
  const events = Array.from({ length: 20 }, (_, index) => ({
    at: `2026-11-15T00:00:${String(index).padStart(2, "0")}.000Z`,
    stage: "delivery",
    level: "info",
    message: `event-${String(index).padStart(2, "0")}`,
  }));
  const server = startServer((request) => {
    if (new URL(request.url).pathname.endsWith("/diagnostics")) {
      return Response.json({
        id: "alpha",
        state: "running",
        events,
        client: { status: "ok", checks: [] },
      });
    }
    return Response.json({ clients: [status({ source: { type: "directory", directory: "/clients/alpha" } })] });
  });
  writeRuntime(dir, server.url.toString());

  const modal = await mountModal(dir);
  await modal.press("RETURN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("20 local event(s)");
  expect(modal.frame()).toContain("event-00");

  await modal.press("END");
  await modal.settle();
  expect(modal.frame()).toContain("event-19");
});

test("W fires from clients but not while an action is busy or inside a form", async () => {
  const { dir } = makeSandbox();
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const server = startServer(async (request) => {
    if (request.method === "POST") {
      await pending;
      return Response.json({ results: [{ id: "alpha", ok: true }], clients: [status()] });
    }
    return Response.json({ clients: [status()] });
  });
  writeRuntime(dir, server.url.toString());
  let requested = 0;
  const modal = await mountModal(dir, undefined, { onWorkspaceRequested: () => { requested += 1; } });

  await modal.pressShift("w");
  expect(requested).toBe(1);

  await modal.press("RETURN");
  await modal.pressShift("w");
  expect(requested).toBe(2);

  await modal.press("RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("start alpha");
  await modal.press("w");
  expect(requested).toBe(2);

  await act(async () => { release(); });
  await modal.settle();

  await modal.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("Sample Client · 1.0.0");
  await modal.press("w");
  expect(requested).toBe(2);
});

test("diagnostics screen redacts token, URL userinfo and query secrets", async () => {
  const { dir } = makeSandbox();
  const server = startServer((request) => {
    if (new URL(request.url).pathname.endsWith("/diagnostics")) {
      return Response.json({
        id: "alpha",
        state: "running",
        events: [{
          at: "2026-11-15T00:00:00.000Z",
          stage: "delivery",
          level: "warn",
          message: "token=screen-secret https://user:pass@host/path?token=query-secret#frag",
        }],
        client: { status: "ok", checks: [] },
      });
    }
    return Response.json({ clients: [status({ source: { type: "directory", directory: "/clients/alpha" } })] });
  });
  writeRuntime(dir, server.url.toString());

  const modal = await mountModal(dir);
  await modal.press("RETURN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await modal.settle();

  const frame = modal.frame();
  expect(frame).toContain("token=[redacted]");
  expect(frame).toContain("https://host/path");
  for (const secret of ["screen-secret", "query-secret", "user:pass", "frag"]) {
    expect(frame).not.toContain(secret);
  }
});

test("catalog installation retries loading and passes the selected client version", async () => {
  const { dir } = makeSandbox();
  const installed: Array<[string, string]> = [];
  let requests = 0;
  const modal = await mountModal(dir, {
    catalog: {
      simulated: true,
      list: async () => {
        if (++requests === 1) throw new Error("Catalog unavailable");
        return [
          { id: "sample", name: "Sample Client", version: "1.0.0" },
          { id: "example", name: "Example Client", version: "2.0.0" },
        ];
      },
      install: async (id, version) => {
        installed.push([id, version]);
        return `Simulated install of ${id}@${version}`;
      },
    },
  });

  await modal.press("ARROW_DOWN", "RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("Mock catalog");
  expect(modal.frame()).toContain("Catalog unavailable");
  expect(modal.frame()).not.toContain("Archive path");
  await modal.press("RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("Example Client · 2.0.0");
  await modal.press("ARROW_DOWN", "RETURN");
  await modal.settle();
  expect(installed).toEqual([["example", "2.0.0"]]);
  expect(modal.frame()).toContain("Simulated install of example@2.0.0");
});

test("developer mode hands local load and pack off to the CLI actions", async () => {
  const { dir } = makeSandbox();
  const loaded: Array<{ directory: string; id?: string }> = [];
  const packed: string[] = [];
  const clients: GatewayInstanceStatus[] = [];
  const server = startServer(() => Response.json({ clients }));
  writeRuntime(dir, server.url.toString());

  const modal = await mountModal(dir, {
    catalog: exampleCatalog,
    developer: {
      load: async (directory, id) => {
        loaded.push({ directory, id });
        clients.push(status({
          id: id ?? "loaded-bot",
          source: { type: "directory", directory },
          state: "idle",
          running: false,
          desired: false,
        }));
        return `loaded ${directory}`;
      },
      pack: async (directory) => { packed.push(directory); return `packed ${directory}`; },
    },
  });
  expect(modal.frame()).toContain("Load client directory");
  expect(modal.frame()).toContain("Export client package");

  await modal.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(modal.frame()).toContain("Client directory");
  await modal.type("/clients/bot");
  await modal.press("RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("Instance ID (optional)");
  await modal.press("RETURN");
  await modal.settle();
  expect(loaded).toEqual([{ directory: "/clients/bot", id: undefined }]);
  expect(modal.frame()).toContain("loaded-bot");

  await modal.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(modal.frame()).toContain("Client directory to export");
  await modal.type("clients/bot");
  await modal.press("RETURN");
  await modal.settle();
  expect(packed).toEqual(["clients/bot"]);
});

test("offline load exposes a config-only instance for secret entry, register, and start", async () => {
  const { dir } = makeSandbox();
  const clientDir = join(dir, "clients", "very-long-directory-name-that-must-not-wrap", "client");
  mkdirSync(clientDir, { recursive: true });
  const fields: GatewayInstanceFields = {
    mode: { label: "Mode", type: "string", enum: ["longpoll", "webhook"], default: "longpoll" },
    "bot-token": { label: "Bot Token", type: "string", required: true, secret: true },
  };
  const registered = new Set<string>();
  let running = false;
  const actionsSeen: string[] = [];
  const server = startServer(async (request) => {
    if (request.method === "POST") {
      const body = await request.json() as { action: string; clientId: string };
      actionsSeen.push(body.action);
      if (body.action === "register") registered.add(body.clientId);
      if (body.action === "start") running = true;
      return Response.json({ results: [{ id: body.clientId, ok: true }], clients: [] });
    }
    const instance = listInstances(dir).find(entry => entry.id === "echo-bot");
    return Response.json({
      clients: registered.has("echo-bot") ? [status({
        id: "echo-bot",
        platform: "test",
        source: { type: "directory", directory: clientDir },
        state: running ? "running" : "idle",
        running,
        desired: running,
        config: fields,
        clientArgs: { ...(instance?.clientArgs ?? {}) },
        secretFields: Object.keys(instance?.credentials ?? {}),
      })] : [],
    });
  });

  const actions: GatewayInstanceActions = {
    catalog: exampleCatalog,
    developer: {
      pack: async (directory) => `packed ${directory}`,
      load: async (directory, id) => {
        upsertInstance(dir, {
          id: id ?? "echo-bot",
          directory,
          clientArgs: { mode: "longpoll" },
          stdio: "inherit",
        });
        return "Loaded echo-bot; saved, not started (Gateway offline)";
      },
    },
    describe: async (id) => {
      const instance = listInstances(dir).find(entry => entry.id === id);
      if (!instance) throw new Error("missing instance");
      return {
        config: fields,
        clientArgs: { ...(instance.clientArgs ?? {}) },
        secretFields: Object.keys(instance.credentials ?? {}),
        stdio: instance.stdio,
        platform: "test",
      };
    },
  };

  const modal = await mountModal(dir, actions);

  await modal.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await modal.type(clientDir);
  await modal.press("RETURN");
  await modal.settle();
  await modal.press("RETURN");
  await modal.settle();

  expect(modal.frame()).toContain("echo-bot");
  expect(modal.frame()).toContain("Configured · Unregistered");
  const configuredLines = modal.frame().split("\n").filter(line => line.includes("Configured · Unregistered"));
  expect(configuredLines).toHaveLength(1);
  expect(configuredLines[0]).not.toContain(clientDir);

  await modal.press("RETURN");
  expect(modal.frame()).toContain("Register with Gateway");
  expect(modal.frame()).not.toContain("Start");

  await modal.press("ARROW_DOWN", "RETURN");
  expect(modal.frame()).toMatch(/Mode\s+▌longpoll\s+▾/);
  await modal.press("RETURN", "ARROW_DOWN");
  expect(modal.frame()).toMatch(/longpoll\s+✓/);
  await modal.press("RETURN");
  expect(modal.frame()).toMatch(/Mode\s+▌webhook\s+▾/);
  await modal.press("ARROW_DOWN", "RETURN");
  await modal.type("123:telegram-secret");
  expect(modal.frame()).toContain("••••••");
  expect(modal.frame()).not.toContain("123:telegram-secret");
  await modal.press("RETURN", "TAB", "RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("Saved echo-bot; configured, not registered");
  expect(listInstances(dir).find(instance => instance.id === "echo-bot")?.clientArgs?.mode).toBe("webhook");

  writeRuntime(dir, server.url.toString());
  await modal.press("ARROW_DOWN", "RETURN");
  await modal.settle();

  await modal.press("ARROW_UP", "RETURN");
  expect(modal.frame()).toContain("Register with Gateway");
  await modal.press("RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("register echo-bot: ok");

  await modal.press("RETURN");
  expect(modal.frame()).toContain("Start");
  await modal.press("RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("start echo-bot: ok");
  expect(actionsSeen).toEqual(["register", "start"]);
});

test("instance ids that match fixed action keys still open the instance", async () => {
  const { dir } = makeSandbox();
  const server = startServer(() => Response.json({
    clients: [status({
      id: "back",
      source: { type: "directory", directory: "/clients/back" },
    })],
  }));
  writeRuntime(dir, server.url.toString());

  const modal = await mountModal(dir);
  await modal.press("RETURN");

  expect(modal.frame()).toContain("Gateway Clients");
  expect(modal.frame()).toContain("Edit configuration");
  expect(modal.frame()).not.toContain("Pack directory");
  expect(modal.backs()).toBe(0);
});

test("edit mode masks configured secrets, saves args, and keeps credential refs", async () => {
  const { dir } = makeSandbox();
  writeFileSync(join(dir, "config.json"), `${JSON.stringify({
    gateway: {
      clients: [{
        id: "alpha",
        directory: "/clients/alpha",
        clientArgs: { mode: "longpoll", "webhook-url": "https://old.example/hook" },
        credentials: { "bot-token": "ATOM_CLIENT_ALPHA_BOT_TOKEN" },
        stdio: "inherit",
      }],
    },
  }, null, 2)}\n`);
  writeFileSync(join(dir, ".env"), "ATOM_CLIENT_ALPHA_BOT_TOKEN=stored-secret\n");

  const server = startServer(() => Response.json({
    clients: [status({ source: { type: "directory", directory: "/clients/alpha" } })],
  }));
  writeRuntime(dir, server.url.toString());

  const modal = await mountModal(dir);
  await modal.press(
    "RETURN",
    "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN",
    "RETURN",
  );

  expect(modal.frame()).toContain("alpha / Configuration");
  expect(modal.frame()).toContain("•••••• (configured)");
  expect(modal.frame()).not.toContain("stored-secret");

  // Mode field -> enum -> webhook, then save from the action bar.
  await modal.press("RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("Mode");
  await modal.press("ARROW_DOWN", "RETURN");
  await modal.settle();
  expect(modal.frame()).toContain("webhook");
  await modal.press("TAB", "RETURN");
  await modal.settle();

  expect(modal.frame()).toContain("Saved alpha; restart/reload to apply");
  const config = JSON.parse(readFileSync(join(dir, "config.json"), "utf8"));
  expect(config.gateway.clients[0].clientArgs).toEqual({
    mode: "webhook",
    "webhook-url": "https://old.example/hook",
  });
  expect(config.gateway.clients[0].credentials).toEqual({ "bot-token": "ATOM_CLIENT_ALPHA_BOT_TOKEN" });
  expect(readFileSync(join(dir, ".env"), "utf8")).toContain("ATOM_CLIENT_ALPHA_BOT_TOKEN=stored-secret");
  expect(readFileSync(join(dir, "config.json"), "utf8")).not.toContain("stored-secret");
});
