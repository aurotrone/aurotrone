import type { Page } from "playwright";

export async function installNativeEmbed(
  page: Page,
  host: { platform: "ios" | "macos" | "android"; formFactor: "phone" | "pad" | "desktop" },
): Promise<void> {
  await page.addInitScript((embed) => {
    Object.assign(window, { __AUROTRONE_NATIVE_EMBED__: embed });
  }, host);
}

export async function installNativeWebChrome(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const nativeWindow = window as Window & {
      __AUROTRONE_NATIVE_WEB_CHROME__?: boolean;
      __AUROTRONE_NATIVE_HISTORY__?: { canGoBack: boolean; canGoForward: boolean };
    };
    nativeWindow["__AUROTRONE_NATIVE_WEB_CHROME__"] = true;
    nativeWindow["__AUROTRONE_NATIVE_HISTORY__"] = {
      canGoBack: false,
      canGoForward: false,
    };
    const stamp = () => {
      document.documentElement.classList.add("o-native-macos", "o-native-web-chrome");
      document.documentElement.style.setProperty("--o-native-titlebar-height", "40px");
      const style = document.createElement("style");
      style.id = "o-native-macos-chrome";
      style.textContent = `@media (min-width: 700px) {
        html.aurotrone-native-macos .sidebar-shell,
        html.aurotrone-native-macos .settings-sidebar__header {
          padding-top: max(14px, var(--o-native-titlebar-height)) !important;
        }
      }`;
      (document.head ?? document.documentElement).appendChild(style);
    };
    if (document.documentElement) {
      stamp();
    } else {
      document.addEventListener("DOMContentLoaded", stamp);
    }
  });
}
