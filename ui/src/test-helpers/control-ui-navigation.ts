import type { Locator, Page } from "playwright";

export function navigationDrawerToggle(page: Page): Locator {
  return page
    .locator("o-app-topbar, o-chat-page, o-new-session-page")
    .getByRole("button", { name: /^(Expand|Collapse) sidebar$/, includeHidden: true })
    .filter({ visible: true })
    .first();
}
