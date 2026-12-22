import { expect, test } from "@playwright/test"

test("company names use the body text color in every theme", async ({ page }) => {
  await page.goto("/experience")
  await expect(page.locator("article strong").first()).toBeVisible()

  const results = await page.evaluate(() => {
    const css = [...document.styleSheets]
      .flatMap((sheet) => {
        try {
          return Array.from(sheet.cssRules, rule => rule.cssText)
        }
        catch {
          return []
        }
      })
      .join("\n")
    const themes = [...new Set(Array.from(css.matchAll(/data-theme="([^"]+)"/g), match => match[1] ?? ""))]
    const root = document.documentElement
    const company = document.querySelector("article strong")
    const context = document.createElement("canvas").getContext("2d")
    if (!company || !context)
      return []

    const luminance = (value: string) => {
      context.fillStyle = "#000"
      context.fillStyle = value
      context.fillRect(0, 0, 1, 1)
      const channels = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((channel) => {
        const srgb = channel / 255
        return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
      })
      const [r = 0, g = 0, b = 0] = channels
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }

    return themes.flatMap(theme =>
      ["dark", "light"].map((mode) => {
        root.dataset.theme = theme
        root.dataset.effectiveMode = mode
        const text = getComputedStyle(company).color
        const lighter = Math.max(luminance(text), luminance(getComputedStyle(root).getPropertyValue("--shell")))
        const darker = Math.min(luminance(text), luminance(getComputedStyle(root).getPropertyValue("--shell")))
        return {
          theme,
          mode,
          matchesBody: text === getComputedStyle(document.body).color,
          ratio: (lighter + 0.05) / (darker + 0.05),
        }
      }),
    )
  })

  expect(results.length).toBeGreaterThan(10)
  expect(results.filter(result => !result.matchesBody || result.ratio < 3)).toEqual([])
})
