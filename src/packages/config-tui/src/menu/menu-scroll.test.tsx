import { afterEach, expect, test } from "bun:test";
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer } from "@opentui/core/testing";
import { MenuScroll } from "./menu-scroll";

const cleanup: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanup.length > 0) await cleanup.pop()!();
});

const LINES = Array.from({ length: 30 }, (_, index) => `line-${String(index).padStart(2, "0")}`);

async function mount(element: ReactNode, width = 40, height = 12) {
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = reactEnvironment.IS_REACT_ACT_ENVIRONMENT;
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width, height });
  const root = createRoot(setup.renderer);
  await act(async () => root.render(element));
  const settle = async () => {
    for (let index = 0; index < 5; index++) {
      await act(async () => { await Bun.sleep(5); });
      await setup.renderOnce();
    }
  };
  await settle();
  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    reactEnvironment.IS_REACT_ACT_ENVIRONMENT = previous;
  });
  const press = async (key: string) => {
    await act(async () => setup.mockInput.pressKey(key));
    await setup.renderOnce();
    await settle();
  };
  return { press, frame: setup.captureCharFrame };
}

function Lines() {
  return <>{LINES.map(line => <text key={line}>{line}</text>)}</>;
}

test("focused scrollbox supports PageDown, Home and End", async () => {
  const view = await mount(
    <MenuScroll height={5} width={20} focusable focused>
      <Lines />
    </MenuScroll>,
  );
  expect(view.frame()).toContain("line-00");
  expect(view.frame()).not.toContain("line-29");

  await view.press("\u001b[6~");
  expect(view.frame()).not.toContain("line-00");

  await view.press("END");
  expect(view.frame()).toContain("line-29");

  await view.press("HOME");
  expect(view.frame()).toContain("line-00");
});

test("sticky scroll keeps the latest line in view", async () => {
  const view = await mount(
    <MenuScroll height={5} width={20} sticky>
      <Lines />
    </MenuScroll>,
  );
  expect(view.frame()).toContain("line-29");
  expect(view.frame()).not.toContain("line-00");
});
