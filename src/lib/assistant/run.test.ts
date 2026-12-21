import type { LanguageModel } from "ai"
import { readUIMessageStream } from "ai"
import { afterEach, describe, expect, it, vi } from "vitest"

import { createFailingModel, createScriptedModel, createStalledModel } from "@/lib/assistant/eval/mock-model"
import { streamAssistant } from "@/lib/assistant/run"

const CONTRACT_MESSAGE = "assistant response is missing a valid control line"

async function run(model: LanguageModel, signal?: AbortSignal) {
  const logged: string[] = []
  vi.spyOn(console, "error").mockImplementation((_tag: unknown, error: unknown) => {
    logged.push(error instanceof Error ? error.message : String(error))
  })

  const stream = streamAssistant({ model, system: "system", messages: [{ role: "user", content: "hi" }], signal })
  let offline = false
  await Array.fromAsync(readUIMessageStream({ stream, onError: () => {
    offline = true
  } }))
  return { logged, offline }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("streamAssistant failure reporting", () => {
  it("reports a timeout before the control line as an abort, not a contract violation", async () => {
    const { logged, offline } = await run(createStalledModel(), AbortSignal.timeout(20))

    expect(offline).toBe(true)
    expect(logged).not.toContain(CONTRACT_MESSAGE)
    expect(logged.join("\n")).toMatch(/aborted/i)
  })

  it("logs only the provider error when the provider fails before any text", async () => {
    const { logged, offline } = await run(createFailingModel())

    expect(offline).toBe(true)
    expect(logged).toEqual(["simulated provider failure"])
  })

  it("accepts a control line with no newline before the answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const stream = streamAssistant({
      model: createScriptedModel("⟦meta disposition=grounded sources=skills⟧Samwel has worked with PostgreSQL."),
      system: "system",
      messages: [{ role: "user", content: "hi" }],
    })
    const messages = await Array.fromAsync(readUIMessageStream({ stream }))
    const last = messages.at(-1)

    expect(last?.parts.flatMap(part => (part.type === "text" ? [part.text] : [])).join("")).toBe("Samwel has worked with PostgreSQL.")
    expect(last?.metadata).toEqual({ disposition: "grounded", sourceIds: ["skills"] })
  })
})
