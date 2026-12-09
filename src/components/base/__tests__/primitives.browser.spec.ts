import "@southneuhof/loom-m3-core/styles/core.css";
import { page, userEvent } from "vitest/browser";
import { afterEach, describe, expect, it } from "vitest";
import { createApp, h, nextTick, ref } from "vue";
import ImagePreview from "../ImagePreview.vue";
import ImagePreviewMulti from "../ImagePreviewMulti.vue";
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

  it("opens a multi-image preview from the keyboard and follows open prop changes", async () => {
    const open = ref(false);
    mount({
      render: () => h(ImagePreviewMulti, {
        images: [{ url: "/one.png", alt: "First image" }],
        isOpen: open.value,
        disableControls: true,
      }),
    });

    const trigger = page.getByRole("button", { name: "Preview image" });
    await userEvent.tab();
    await expect.element(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Close image preview" }).click();
    open.value = true;
    await expect.element(page.getByRole("dialog")).toBeVisible();
    open.value = false;
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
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
});
