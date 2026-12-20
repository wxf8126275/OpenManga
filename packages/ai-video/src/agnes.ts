import { ProviderError, type VideoClipAspect, type VideoResolution, videoModel } from "@openmanga/domain";
import type { Logger } from "@openmanga/logger";
import { findVideoUrl } from "./direct.ts";
import type { VideoAIProvider, VideoPoll, VideoRequest, VideoResult } from "./index.ts";

/** Agnes's resolution tiers by our resolution. Flash and 3.0 Preview each accept only one. */
const AGNES_SIZE: Record<string, string> = { "480p": "720P", "720p": "720P", "1080p": "1080P" };

const POLICY = /safety|moderat|policy|sensitive|nsfw|inappropriate|violat/i;
const b64 = (d: Uint8Array, mime: string) => `data:${mime};base64,${Buffer.from(d).toString("base64")}`;

/**
 * Agnes Video (OpenAI Videos-compatible, asynchronous): POST /videos creates a task, then
 * GET /agnesapi?video_id=…&model_name=… reports progress and the finished file's URL.
 *
 * Out of the box this runs text-to-video: Agnes takes first/last frames and reference images as *publicly reachable*
 * URLs, and this app serves assets only after authorization. A shot with artwork therefore asks for a model that
 * animates images (fal, Kling, Google, …); `imageToVideo` on its catalog entry says the same.
 */
export class AgnesVideoProvider implements VideoAIProvider {
  readonly provider = "agnes";
  readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly opts: {
      apiKey: string;
      model: string;
      /** `https://api.agnes-ai.cn/v1` */
      baseUrl: string;
      timeoutMs?: number;
      logger?: Logger;
      fetch?: typeof fetch;
    },
  ) {
    this.model = opts.model;
    this.fetchImpl = opts.fetch ?? fetch;
  }

  /** The API root without `/v1`: the task query lives at `/agnesapi`. */
  private get root() {
    return this.opts.baseUrl.replace(/\/v1\/?$/, "").replace(/\/$/, "");
  }

  private fail(code: ConstructorParameters<typeof ProviderError>[1], message: string, raw?: unknown) {
    return new ProviderError(this.provider, code, `Agnes: ${message}`, { raw });
  }

  private headers() {
    return { authorization: `Bearer ${this.opts.apiKey}`, "content-type": "application/json" };
  }

  async submit(req: VideoRequest, signal?: AbortSignal): Promise<{ id: string }> {
    if (req.image)
      throw this.fail(
        "invalid_request",
        "Agnes image-to-video needs a publicly reachable frame URL, which this server does not provide; pick a model that animates images, or draw the shot with text-to-video",
      );
    if (req.endImage) throw this.fail("invalid_request", "Agnes text-to-video takes no end frame");
    const m = videoModel(this.model);
    if (!m?.textToVideo) throw this.fail("invalid_request", `${this.model} cannot make a clip from words alone`);
    const size = AGNES_SIZE[req.resolution] ?? "720P";
    const body = {
      model: this.model,
      prompt: req.prompt,
      mode: "text",
      seconds: String(Math.round(req.seconds)),
      size,
      aspect_ratio: req.aspect,
      ...(req.seed != null ? { seed: req.seed } : {}),
      n: 1,
    };
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.opts.baseUrl.replace(/\/$/, "")}/videos`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(body),
        signal: signal ?? AbortSignal.timeout(this.opts.timeoutMs ?? 180_000),
      });
    } catch (e) {
      throw this.fail("network", (e as Error).message);
    }
    const text = await res.text().catch(() => "");
    let json: { video_id?: string; id?: string; task_id?: string; error?: unknown; message?: string } = {};
    try {
      json = JSON.parse(text);
    } catch {
      if (res.ok) throw this.fail("invalid_response", "task creation returned non-JSON");
    }
    if (!res.ok) throw this.error(res.status, json.message ?? text.slice(0, 300), json);
    const id = json.video_id ?? json.task_id ?? json.id;
    if (!id) throw this.fail("invalid_response", "task creation returned no video_id");
    return { id };
  }

  private error(status: number, message: string, raw?: unknown) {
    const code =
      status === 401 || status === 403
        ? "auth"
        : status === 402
          ? "quota"
          : status === 429
            ? "rate_limited"
            : status >= 500
              ? "server_error"
              : POLICY.test(message)
                ? "content_policy"
                : "invalid_request";
    return this.fail(code, message, raw);
  }

  async poll(id: string, signal?: AbortSignal): Promise<VideoPoll> {
    const url = `${this.root}/agnesapi?video_id=${encodeURIComponent(id)}&model_name=${encodeURIComponent(this.model)}`;
    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        headers: this.headers(),
        signal: signal ?? AbortSignal.timeout(this.opts.timeoutMs ?? 180_000),
      });
    } catch (e) {
      // A slow answer means "still working", not a failed clip: the caller polls the same video_id again.
      throw this.fail("timeout", (e as Error).message);
    }
    const text = await res.text().catch(() => "");
    let json: {
      status?: string;
      progress?: number;
      url?: string;
      error?: { message?: string } | string | null;
      size?: string;
      seed?: number;
      internal_status?: string;
    } = {};
    try {
      json = JSON.parse(text);
    } catch {
      throw this.fail("invalid_response", "task query returned non-JSON");
    }
    if (!res.ok) throw this.error(res.status, text.slice(0, 300), json);
    const status = (json.status ?? json.internal_status ?? "").toLowerCase();
    if (status === "completed" || status === "succeeded") {
      const url = json.url ?? findVideoUrl(json);
      if (!url) throw this.fail("invalid_response", "the task completed without a video URL", json);
      return { state: "done", ...(await this.download(url, signal)), seed: json.seed ?? null };
    }
    if (status === "failed" || status === "error") {
      const m = typeof json.error === "string" ? json.error : (json.error?.message ?? "the task failed");
      throw this.fail(POLICY.test(m) ? "content_policy" : "invalid_response", m, json);
    }
    return { state: status === "queued" || status === "pending" ? "queued" : "running", position: null };
  }

  private async download(url: string, signal?: AbortSignal): Promise<VideoResult> {
    let res: Response;
    try {
      res = await this.fetchImpl(url, { signal: signal ?? AbortSignal.timeout(5 * 60_000) });
    } catch (e) {
      throw this.fail("server_error", `video download failed: ${(e as Error).message}`);
    }
    if (!res.ok) throw this.fail("server_error", `video download failed (HTTP ${res.status})`);
    return {
      data: new Uint8Array(await res.arrayBuffer()),
      mime: res.headers.get("content-type")?.startsWith("video/") ? res.headers.get("content-type")! : "video/mp4",
      seed: null,
      raw: { url: url.split("?")[0] },
    };
  }

  /** Agnes documents no cancel; the task keeps running and is billed. Best effort only. */
  async cancel(_id: string) {}
}

export type { VideoClipAspect, VideoResolution };
