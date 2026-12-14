import type { Page } from "@playwright/test"
import { expect, test } from "@playwright/test"

type HomeSection = "home" | "skills" | "experience" | "projects" | "contact"

function mobileSectionName(section: HomeSection) {
  return new RegExp(`^${section}\\b`, "i")
}

async function openMobileNav(page: Page) {
  await page.getByRole("button", { name: "Open navigation menu" }).click()
  const dialog = page.getByRole("dialog", { name: "Samwel Omwenga" })
  await expect(dialog).toBeVisible()
  return dialog
}

async function navigateToSection(page: Page, section: HomeSection, isMobile: boolean) {
  if (isMobile) {
    const dialog = await openMobileNav(page)
    await dialog.getByRole("button", { name: mobileSectionName(section) }).click()
    await expect(dialog).toBeHidden()
    return
  }

  const tab = page.getByRole("tab", { name: `~/${section}` })
  await tab.click()
  await expect(tab).toHaveAttribute("aria-selected", "true")
}

test("extension-injected html attributes do not trip hydration", async ({ page }) => {
  const hydrationErrors: string[] = []

  page.on("console", (message) => {
    const text = message.text()
    if (message.type() === "error" && text.includes("A tree hydrated but some attributes")) {
      hydrationErrors.push(text)
    }
  })

  await page.addInitScript(() => {
    const markDom = () => {
      document.documentElement?.setAttribute("data-scribe-recorder-ready", "true")
      document.body?.setAttribute("data-gr-ext-installed", "")
    }

    markDom()

    if (!document.documentElement || !document.body) {
      const observer = new MutationObserver(() => {
        markDom()

        if (document.documentElement && document.body) {
          observer.disconnect()
        }
      })

      observer.observe(document, { childList: true, subtree: true })
    }
  })
  await page.goto("/")
  await expect(page.locator("html")).toHaveAttribute("data-scribe-recorder-ready", "true")
  await expect(page.locator("body")).toHaveAttribute("data-gr-ext-installed", "")
  await expect(page.getByRole("main", { name: "Portfolio terminal" })).toBeVisible()

  expect(hydrationErrors).toEqual([])
})

test.describe("terminal portfolio", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("main", { name: "Portfolio terminal" })).toBeVisible()
  })

  test("renders the terminal home screen", async ({ page, isMobile }) => {
    await expect(page.getByRole("heading", { name: /Samwel Omwenga/i, level: 1 })).toBeVisible()
    // "Software" renders via <TerminalText>, which keeps a visually-hidden full
    // copy for screen readers plus an animated copy — two matches. Take the
    // first (the screen-reader copy, always the full string) so the duplicate
    // doesn't trip strict mode.
    await expect(page.getByText("Software", { exact: true }).first()).toBeVisible()
    await expect(page.locator("#assistant-console-title")).toHaveText("Samwel AI assistant")

    if (isMobile) {
      const dialog = await openMobileNav(page)
      await expect(dialog.getByRole("button", { name: mobileSectionName("home") })).toHaveAttribute("aria-current", "page")
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
    }
    else {
      await expect(page.getByRole("tab", { name: "~/home" })).toHaveAttribute("aria-selected", "true")
    }
  })

  test("tab navigation activates and scrolls to a section", async ({ page, isMobile }) => {
    await navigateToSection(page, "projects", isMobile)
    await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible()
  })

  test("skills show brand icons", async ({ page, isMobile }) => {
    await navigateToSection(page, "skills", isMobile)

    for (const skill of ["HTML5", "React", "Git"]) {
      await expect(page.locator(`[data-skill="${skill}"] svg`)).toBeVisible()
    }
  })

  test("experience timeline reveals the featured role", async ({ page, isMobile }) => {
    await navigateToSection(page, "experience", isMobile)

    await expect(page.getByRole("heading", { name: "Featured Experience" })).toBeVisible()
    await expect(page.getByText("Africa Cloud Space", { exact: true })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Full-Stack Developer" })).toBeVisible()
  })

  test("theme dialog switches palette and persists", async ({ page }) => {
    await page.getByRole("button", { name: /tokyo/ }).click()
    const dialog = page.getByRole("dialog", { name: "Theme settings" })
    await expect(dialog).toBeVisible()

    await dialog.getByRole("button", { name: "catppuccin", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute("data-theme", "catppuccin")
    await expect(page.locator("html")).toHaveAttribute("data-effective-mode", "dark")

    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()

    await page.reload()
    await expect(page.locator("html")).toHaveAttribute("data-theme", "catppuccin")
    await expect(page.locator("html")).toHaveAttribute("data-effective-mode", "dark")
  })

  test("theme dialog exposes the Herdr theme catalog", async ({ page }) => {
    await page.getByRole("button", { name: /tokyo/ }).click()
    const dialog = page.getByRole("dialog", { name: "Theme settings" })

    for (const theme of [
      "terminal",
      "dracula",
      "nord",
      "one dark",
      "rose pine",
      "catppuccin latte",
      "tokyo day",
      "gruvbox light",
      "one light",
      "kanagawa lotus",
      "rose pine dawn",
    ]) {
      await expect(dialog.getByRole("button", { name: theme, exact: true })).toBeVisible()
    }
  })

  test("theme dialog exposes downloaded VS Code themes", async ({ page }) => {
    await page.getByRole("button", { name: /tokyo/ }).click()
    const dialog = page.getByRole("dialog", { name: "Theme settings" })

    for (const theme of [
      "Night Owl",
      "Better Solarized Dark",
      "Better Selenized Dark",
      "poimandres",
      "poimandres-storm",
      "Sapphire (Dim)",
      "City Lights",
      "Winter is Coming (Dark Black)",
      "Vue Theme High Contrast",
      "Dark (Visual Studio - C/C++)",
      "Visual Studio 2019 Light",
    ]) {
      await expect(dialog.getByRole("button", { name: theme, exact: true })).toBeVisible()
    }

    await expect(dialog.getByRole("button", { name: /No Italics|Italics/ })).toHaveCount(0)
  })

  test("theme catalog scrolls within the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 720 })
    await page.getByRole("button", { name: /tokyo/ }).click()

    const dialog = page.getByRole("dialog", { name: "Theme settings" })
    const metrics = await dialog.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      const scroller = element.querySelector<HTMLElement>("[data-theme-list]")

      return {
        dialogHeight: rect.height,
        viewportHeight: window.innerHeight,
        listCanScroll: scroller ? scroller.scrollHeight > scroller.clientHeight : false,
        listOverflow: scroller ? getComputedStyle(scroller).overflowY : "",
      }
    })

    expect(metrics.dialogHeight).toBeLessThanOrEqual(metrics.viewportHeight)
    expect(metrics.listCanScroll).toBe(true)
    expect(metrics.listOverflow).toMatch(/auto|scroll/)
  })

  test("selecting a light catalog theme sets light mode", async ({ page }) => {
    await page.getByRole("button", { name: /tokyo/ }).click()
    const dialog = page.getByRole("dialog", { name: "Theme settings" })

    await dialog.getByRole("button", { name: "Night Owl Light", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night-owl")
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light")
    await expect(page.locator("html")).toHaveAttribute("data-effective-mode", "light")
  })

  test("keyboard shortcut opens the theme dialog", async ({ page }) => {
    await page.keyboard.press("/")
    await expect(page.getByRole("dialog", { name: "Theme settings" })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog", { name: "Theme settings" })).toBeHidden()
  })

  test("color mode toggle updates the effective mode", async ({ page, isMobile }) => {
    const modeGroup = page.getByRole("group", { name: "Color mode" })

    async function expandModeSwitchOnMobile() {
      await expect(modeGroup.locator("button:visible")).toHaveCount(1)
      await modeGroup.locator("button:visible").first().click()
    }

    async function pickMode(label: string) {
      if (isMobile) {
        await expandModeSwitchOnMobile()
      }
      await page.getByRole("button", { name: `Use ${label} mode` }).click()
    }

    await pickMode("light")
    await expect(page.locator("html")).toHaveAttribute("data-effective-mode", "light")
    await pickMode("dark")
    await expect(page.locator("html")).toHaveAttribute("data-effective-mode", "dark")
  })

  test("auto mode falls back to dark when color scheme media is unavailable", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: undefined,
      })
    })
    await page.goto("/")

    await expect(page.locator("html")).toHaveAttribute("data-mode", "auto")
    await expect(page.locator("html")).toHaveAttribute("data-effective-mode", "dark")
  })

  test("assistant chip streams a grounded answer from the backend", async ({ page }) => {
    // Mock the route with the UI-message-stream SSE the client expects, so the
    // test is deterministic and never calls the real model.
    await page.route("**/api/assistant", async (route) => {
      const chunks = [
        { type: "start" },
        { type: "text-start", id: "0" },
        { type: "text-delta", id: "0", delta: "Samwel builds web and mobile products with Next.js and .NET." },
        { type: "text-end", id: "0" },
        { type: "finish" },
      ]
      const body = `${chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`
      await route.fulfill({
        status: 200,
        headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
        body,
      })
    })

    await page.getByRole("button", { name: "recruiter summary" }).click()
    await expect(page.getByText("Summarize my best projects for a recruiter")).toBeVisible()
    await expect(page.getByText(/Samwel builds web and mobile products/)).toBeVisible({ timeout: 15_000 })
  })

  test("assistant shows an offline notice without a fabricated answer when the backend is down", async ({ page }) => {
    // A missing key surfaces as the 503 offline transport state — the assistant
    // must say so and never invent a fallback answer.
    await page.route("**/api/assistant", route =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ status: "offline", reason: "missing_config" }),
      }))

    await page.getByRole("button", { name: "recruiter summary" }).click()
    await expect(page.getByText("Summarize my best projects for a recruiter")).toBeVisible()
    await expect(page.getByText(/Samwel AI assistant is offline for now/)).toBeVisible({ timeout: 15_000 })
    // The header status pill flips to the exact "offline" transport state.
    await expect(page.getByText("offline", { exact: true })).toBeVisible()
  })

  test("projects section lists the featured cards", async ({ page, isMobile }) => {
    await navigateToSection(page, "projects", isMobile)
    await expect(page.getByRole("heading", { name: "Chalk App" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Laneway" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Weather App" })).toBeVisible()
  })

  test("project cards expose stack badges and configured actions", async ({ page, isMobile }) => {
    await navigateToSection(page, "projects", isMobile)

    const chalkCard = page.getByRole("article", { name: "Chalk App" })
    const chalkStack = chalkCard.getByRole("list", { name: "Chalk App tech stack" })

    await expect(chalkStack.getByText("React Native", { exact: true })).toBeVisible()
    await expect(chalkStack.locator("[data-project-skill=\"React Native\"] svg")).toBeVisible()
    await expect(chalkCard.getByText("live", { exact: true })).toBeVisible()
    await expect(chalkCard.getByRole("link", { name: "Download on Play Store", exact: true })).toHaveAttribute("href", "https://play.google.com/store/apps/details?id=com.omwenga.ChalkApp")
    await expect(chalkCard.getByRole("link", { name: "Join tester group" })).toHaveCount(0)

    await page.goto("/projects")

    const weatherCard = page.getByRole("article", { name: "Weather App" })
    await expect(weatherCard.getByRole("link", { name: "code" })).toHaveAttribute("href", "https://github.com/Samwelomwenga/weather-app")

    const lanewayCard = page.getByRole("article", { name: "Laneway", exact: true })
    await expect(lanewayCard.getByRole("link", { name: "Visit live site" })).toHaveAttribute("href", "https://laneway-app.samwelomwenga.com")
    await expect(lanewayCard.getByRole("link", { name: "Read API docs" })).toHaveAttribute("href", "https://laneway-api.samwelomwenga.com/scalar/v1")
    await expect(lanewayCard.getByRole("link", { name: "View UI code" })).toHaveAttribute("href", "https://github.com/Samwelomwenga/laneway-ui")
    await expect(lanewayCard.getByRole("link", { name: "View API code" })).toHaveAttribute("href", "https://github.com/Samwelomwenga/laneway-api")
  })

  test("contact form exposes labeled fields and a live status region", async ({ page, isMobile }) => {
    await navigateToSection(page, "contact", isMobile)

    await expect(page.getByRole("heading", { name: "Contact", exact: true })).toBeVisible()
    await expect(page.getByLabel("name")).toBeVisible()
    await expect(page.getByLabel("email")).toBeVisible()
    await expect(page.getByLabel("message")).toBeVisible()
    await expect(page.getByRole("button", { name: "send message" })).toBeVisible()
    // The submit-state feedback lives in a persistent aria-live region so the
    // idle → submitting → success/error swap is announced, not just animated.
    await expect(page.getByRole("status")).toBeVisible()
  })

  test("project archive lists the full library", async ({ page }) => {
    await page.goto("/projects")
    await expect(page.getByRole("heading", { name: "Project Library" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Chalk App" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Weather App" })).toBeVisible()
  })

  test("archive navigation returns to the selected home section", async ({ page, isMobile }) => {
    await page.goto("/projects")
    await navigateToSection(page, "contact", isMobile)

    await expect(page).toHaveURL(/#contact/)
    await expect(page.getByRole("heading", { name: "Contact", exact: true })).toBeVisible()
  })

  test("blog archive is reachable", async ({ page }) => {
    await page.goto("/blogs")
    await expect(page.getByRole("heading", { name: "Blog Library" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "React Native navigation with Expo Router" })).toBeVisible()
  })
})
