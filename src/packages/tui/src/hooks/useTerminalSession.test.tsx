import { afterEach, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer } from "@opentui/core/testing";
import type { ProgramStatus } from "@opentui/core";
import { ATOM_STATUS_ID } from "@atom-neo/tui-kit";
import { useTerminalSession } from "./useTerminalSession";

const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanup.length > 0) await cleanup.pop()!();
});

function Harness({ busy }: { busy: boolean }) {
  useTerminalSession("/tmp/atom", busy);
  return <text>{busy ? "busy" : "idle"}</text>;
}

test("notifies only when a chat task stayed busy for five seconds", async () => {
  const originalNow = Date.now;
  let now = 1_000;
  Date.now = () => now;
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width: 40, height: 10 });
  const notifications: string[] = [];
  const statuses: ProgramStatus[] = [];
  setup.renderer.triggerNotification = (message) => { notifications.push(message); return true; };
  setup.renderer.setProgramStatus = (status) => { statuses.push(status); return true; };
  const root = createRoot(setup.renderer);
  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    Date.now = originalNow;
  });

  const render = async (busy: boolean) => {
    await act(async () => root.render(<Harness busy={busy} />));
  };

  await render(false);
  now = 2_000;
  await render(true);
  now = 4_000;
  await render(false);
  expect(notifications).toEqual([]);

  now = 10_000;
  await render(true);
  now = 16_000;
  await render(false);
  expect(notifications).toEqual(["Task finished"]);

  await act(async () => root.unmount());
  const clear = statuses[statuses.length - 1];
  expect(clear).toEqual({ state: "clear", id: ATOM_STATUS_ID });
  cleanup.pop();
  setup.renderer.destroy();
  Date.now = originalNow;
});
