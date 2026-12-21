import type { LanguageModel } from "ai"
import { APICallError, readUIMessageStream } from "ai"
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test"
import { afterEach, describe, expect, it, vi } from "vitest"

import { createScriptedModel } from "@/lib/assistant/eval/mock-model"
import { withFallback } from "@/lib/assistant/fallback"
import { streamAssistant } from "@/lib/assistant/run"

const ANSWER = "⟦meta disposition=grounded sources=-⟧\nFrom the fallback."

function overloadedModel() {
  return new MockLanguageModelV4({
    doStream: async () => {
      throw new APICallError({
        message: "This model is currently experiencing high demand.",
        url: "https://example.test",
        requestBodyValues: {},
        statusCode: 503,
        isRetryable: true,
      })
    },
  })
}

function hangingModel() {
  return new MockLanguageModelV4({
    doStream: ({ abortSignal }) => new Promise((_, reject) => {
      abortSignal?.addEventListener("abort", () => reject(abortSignal.reason))
    }),
  })
}

function cutOffModel() {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: convertArrayToReadableStream([
        { type: "stream-start", warnings: [] },
        { type: "text-start", id: "0" },
        { type: "text-delta", id: "0", delta: "⟦meta disposition=grounded sources=-⟧\nSamwel is based in Nairobi, Kenya, but" },
        { type: "finish", finishReason: { unified: "other", raw: undefined }, usage: {
          inputTokens: { total: undefined, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: undefined, text: undefined, reasoning: undefined },
        } },
      ]),
    }),
  })
}

async function answerText(model: LanguageModel) {
  vi.spyOn(console, "error").mockImplementation(() => {})
  const stream = streamAssistant({ model, system: "system", messages: [{ role: "user", content: "hi" }], signal: AbortSignal.timeout(2_000) })
  let offline = false
  let text = ""
  for await (const message of readUIMessageStream({ stream, onError: () => {
    offline = true
  } })) {
    text = message.parts.flatMap(part => (part.type === "text" ? [part.text] : [])).join("")
  }
  return { offline, text }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("withFallback", () => {
  it("answers from the fallback when the primary model returns 503", async () => {
    const result = await answerText(withFallback(overloadedModel(), createScriptedModel(ANSWER), { firstResponseMs: 500 }))

    expect(result).toEqual({ offline: false, text: "From the fallback." })
  })

  it("answers from the fallback when the primary model never responds", async () => {
    const result = await answerText(withFallback(hangingModel(), createScriptedModel(ANSWER), { firstResponseMs: 50 }))

    expect(result).toEqual({ offline: false, text: "From the fallback." })
  })

  it("answers from the fallback when the primary stream stops partway", async () => {
    const result = await answerText(withFallback(cutOffModel(), createScriptedModel(ANSWER), { firstResponseMs: 500 }))

    expect(result).toEqual({ offline: false, text: "From the fallback." })
  })

  it("goes offline instead of showing a cut-off answer when both models stop partway", async () => {
    const result = await answerText(withFallback(cutOffModel(), cutOffModel(), { firstResponseMs: 500 }))

    expect(result).toEqual({ offline: true, text: "" })
  })

  it("does not call the fallback when the primary model answers", async () => {
    const fallback = overloadedModel()
    const primary = createScriptedModel("⟦meta disposition=grounded sources=-⟧\nFrom the primary.")

    const result = await answerText(withFallback(primary, fallback, { firstResponseMs: 500 }))

    expect(result).toEqual({ offline: false, text: "From the primary." })
    expect(fallback.doStreamCalls).toHaveLength(0)
  })
})
