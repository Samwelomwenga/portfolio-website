import { describe, expect, it } from "vitest"

import { parseMetaLine } from "@/lib/assistant/meta"

describe("parseMetaLine", () => {
  it("parses the documented form", () => {
    expect(parseMetaLine("⟦meta disposition=grounded sources=skills,about-1⟧"))
      .toEqual({ disposition: "grounded", sourceIds: ["skills", "about-1"] })
  })

  it("parses the short form the fallback model sometimes writes", () => {
    expect(parseMetaLine("⟦meta grounded=skills-languages,proj-laneway⟧"))
      .toEqual({ disposition: "grounded", sourceIds: ["skills-languages", "proj-laneway"] })
  })

  it("rejects a short form with an unknown disposition", () => {
    expect(parseMetaLine("⟦meta confident=skills⟧")).toBeNull()
  })
})
