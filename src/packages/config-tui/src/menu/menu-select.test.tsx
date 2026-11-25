import { afterEach, expect, test } from "bun:test";
import { act, useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer } from "@opentui/core/testing";
import { MenuSelect } from "./menu-select";
import type { MenuSelectOption } from "./menu-select";

const cleanup: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanup.length > 0) await cleanup.pop()!();
});

const OPTIONS: MenuSelectOption[] = [
  { key: "one", label: "One", description: "first item" },
  { key: "two", label: "Two", description: "second item" },
  { key: "three", label: "Three", description: "third item" },
];

async function mount(element: ReactNode, width = 60, height = 20) {
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = reactEnvironment.IS_REACT_ACT_ENVIRONMENT;
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width, height });
  const root = createRoot(setup.renderer);
  await act(async () => root.render(element));
  await settle();
  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    reactEnvironment.IS_REACT_ACT_ENVIRONMENT = previous;
  });
  async function settle() {
    for (let index = 0; index < 5; index++) {
      await act(async () => { await Bun.sleep(5); });
      await setup.renderOnce();
    }
  }
  const press = async (key: string, modifiers?: { shift?: boolean }) => {
    await act(async () => setup.mockInput.pressKey(key, modifiers));
    await setup.renderOnce();
    await settle();
  };
  return { press, frame: setup.captureCharFrame };
}

function Harness({ options = OPTIONS, showDescription = true }: {
  options?: MenuSelectOption[];
  showDescription?: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const [activated, setActivated] = useState("");
  return (
    <box flexDirection="column">
      <MenuSelect
        options={options}
        selected={selected}
        onSelectionChange={setSelected}
        onActivate={(_index, option) => setActivated(option.key)}
        height={8}
        width={40}
        showDescription={showDescription}
      />
      <text>{`selected=${selected} activated=${activated}`}</text>
    </box>
  );
}

test("moves, wraps and activates with the native select keys", async () => {
  const view = await mount(<Harness />);
  expect(view.frame()).toContain("▶ One");
  expect(view.frame()).toContain("first item");

  await view.press("ARROW_DOWN");
  expect(view.frame()).toContain("▶ Two");
  expect(view.frame()).toContain("selected=1");

  await view.press("RETURN");
  expect(view.frame()).toContain("activated=two");

  await view.press("ARROW_UP");
  await view.press("ARROW_UP");
  expect(view.frame()).toContain("▶ Three");
  expect(view.frame()).toContain("selected=2");
});

test("Shift+Down fast-scrolls through the native select", async () => {
  const options = Array.from({ length: 12 }, (_, index) => ({
    key: `item-${index}`,
    label: `Item ${index}`,
  }));
  const view = await mount(<Harness options={options} />);
  await view.press("ARROW_DOWN", { shift: true });
  expect(view.frame()).toContain("selected=5");
  expect(view.frame()).toContain("▶ Item 5");
});

test("descriptions render on a second line only when enabled", async () => {
  const withDescription = await mount(<Harness showDescription />);
  expect(withDescription.frame()).toContain("first item");

  const withoutDescription = await mount(<Harness showDescription={false} />);
  expect(withoutDescription.frame()).not.toContain("first item");
});

test("empty option lists keep the configured empty text", async () => {
  const view = await mount(
    <MenuSelect
      options={[]}
      selected={0}
      onSelectionChange={() => {}}
      onActivate={() => {}}
      emptyText="Nothing configured."
    />,
  );
  expect(view.frame()).toContain("Nothing configured.");
});
