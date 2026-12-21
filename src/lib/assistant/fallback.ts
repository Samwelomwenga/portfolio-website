import type { LanguageModel, LanguageModelMiddleware } from "ai"
import { wrapLanguageModel } from "ai"

import "server-only"

type WrapStreamOptions = Parameters<NonNullable<LanguageModelMiddleware["wrapStream"]>>[0]
type ProviderModel = WrapStreamOptions["model"]
type CallOptions = WrapStreamOptions["params"]
type StreamResult = Awaited<ReturnType<ProviderModel["doStream"]>>
type StreamPart = StreamResult["stream"] extends ReadableStream<infer P> ? P : never

const COMPLETE_FINISH = new Set(["stop", "length"])

class IncompleteAnswerError extends Error {}

function asProviderModel(model: LanguageModel): ProviderModel {
  if (typeof model === "string" || model.specificationVersion !== "v4")
    throw new TypeError("withFallback needs a v4 provider model instance")
  return model
}

async function readAll(stream: ReadableStream<StreamPart>): Promise<StreamPart[]> {
  const reader = stream.getReader()
  const parts: StreamPart[] = []
  for (let next = await reader.read(); !next.done; next = await reader.read())
    parts.push(next.value)
  return parts
}

function replay(parts: StreamPart[]): ReadableStream<StreamPart> {
  return new ReadableStream({
    start(controller) {
      for (const part of parts)
        controller.enqueue(part)
      controller.close()
    },
  })
}

/**
 * Runs one model call and reads its whole stream before handing it on.
 *
 * Gemini can send a 503 in the middle of a stream that already returned 200.
 * `@ai-sdk/google` reports that as a normal finish with reason "other", so a
 * visitor would see half an answer. Reading to the end lets the caller reject
 * that answer and try another model instead.
 */
async function completeAnswer(model: ProviderModel, params: CallOptions, firstResponseMs?: number): Promise<StreamResult> {
  const attempt = new AbortController()
  const outer = params.abortSignal
  const forwardAbort = () => attempt.abort(outer?.reason)
  outer?.addEventListener("abort", forwardAbort, { once: true })
  const timer = firstResponseMs === undefined
    ? undefined
    : setTimeout(() => attempt.abort(new Error(`no response within ${firstResponseMs}ms`)), firstResponseMs)
  try {
    const result = await model.doStream({ ...params, abortSignal: attempt.signal })
    clearTimeout(timer)

    const parts = await readAll(result.stream)
    const failure = parts.find(part => part.type === "error")
    if (failure)
      throw failure.error
    const finish = parts.find(part => part.type === "finish")
    if (!finish || !COMPLETE_FINISH.has(finish.finishReason.unified))
      throw new IncompleteAnswerError(`${model.modelId} stopped before finishing (${finish?.finishReason.unified ?? "no finish"})`)

    return { ...result, stream: replay(parts) }
  }
  finally {
    clearTimeout(timer)
    outer?.removeEventListener("abort", forwardAbort)
  }
}

export function withFallback(primary: LanguageModel, fallback: LanguageModel, options: { firstResponseMs: number }): LanguageModel {
  const primaryModel = asProviderModel(primary)
  const fallbackModel = asProviderModel(fallback)

  return wrapLanguageModel({
    model: primaryModel,
    middleware: {
      wrapStream: async ({ params }) => {
        try {
          return await completeAnswer(primaryModel, params, options.firstResponseMs)
        }
        catch (error) {
          if (params.abortSignal?.aborted)
            throw error
          console.error(`[assistant] ${primaryModel.modelId} failed, falling back to ${fallbackModel.modelId}:`, error)
          return completeAnswer(fallbackModel, params)
        }
      },
    },
  })
}
