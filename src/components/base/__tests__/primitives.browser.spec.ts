import "@southneuhof/loom-m3-core/styles/core.css";
import { page } from "vitest/browser";
import { afterEach, describe, expect, it } from "vitest";
import { createApp, h, nextTick, ref } from "vue";
import ImagePreview from "../ImagePreview.vue";
import ChipFilter from "../../composites/ChipFilter.vue";
import ViewTabs from "../../composites/ViewTabs.vue";

const apps: Array<ReturnType<typeof createApp>> = [];

async function settle() {
  await nextTick();
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  await nextTick();
}

function mount(
  component: any,
  props: Record<string, unknown> = {},
  slots: Record<string, () => unknown> = {},
) {
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({ render: () => h(component, props, slots) });
  app.mount(host);
  apps.push(app);
  return host;
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = "";
});

describe("shared primitive browser behavior", () => {
  it("keeps ImagePreview mounted while its close transition runs", async () => {
    const host = mount(ImagePreview, {
      imageURL: "/full.png",
      thumbnailURL: "/thumb.png",
    });

    host.querySelector("button")!.click();
    await settle();

    const close = document.body.querySelector('[data-testid="image-preview-close"]') as HTMLButtonElement;
    close.click();
    await nextTick();

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.hasAttribute("data-closed")).toBe(true);
  });

  it("selects a tab through its accessible state and bound model", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const model = ref("qa");
    const app = createApp({
      render: () =>
        h(ViewTabs, {
          modelValue: model.value,
          "onUpdate:modelValue": (value: string) => (model.value = value),
          items: [{ value: "qa", label: "QA" }, { value: "hsse", label: "HSSE" }],
          label: "KPI category",
        }),
    });
    app.mount(host);
    apps.push(app);
    await settle();

    const tabs = host.querySelectorAll('[role="tab"]');
    expect(tabs).toHaveLength(2);
    await page.getByRole("tab", { name: "HSSE" }).click();
    await settle();

    expect(model.value).toBe("hsse");
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
  });

  it("clears optional chips and keeps required chips selected", async () => {
    const optional = ref<string | null>("one");
    const required = ref<string | null>("one");
    const host = document.createElement("div");
    document.body.append(host);
    const app = createApp({
      render: () => h("div", [
        h(ChipFilter, {
          modelValue: optional.value,
          "onUpdate:modelValue": (value: string | null) => (optional.value = value),
          items: [{ id: "one", label: "One" }],
          selection: "optional",
        }),
        h(ChipFilter, {
          modelValue: required.value,
          "onUpdate:modelValue": (value: string | null) => (required.value = value),
          items: [{ id: "one", label: "One" }],
          selection: "required",
        }),
      ]),
    });
    app.mount(host);
    apps.push(app);
    await settle();

    const chips = host.querySelectorAll("button");
    (chips[0] as HTMLElement).click();
    (chips[1] as HTMLElement).click();
    await settle();

    expect(optional.value).toBeNull();
    expect(required.value).toBe("one");
    expect(chips[1].getAttribute("aria-pressed")).toBe("true");
  });
});
