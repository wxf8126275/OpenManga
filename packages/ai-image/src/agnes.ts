import { ProviderError } from "@openmanga/domain/browser";
import { probeImage, type SizeOption } from "@openmanga/image-utils";
import { type BaseOpts, JsonImageProvider } from "./compat.ts";
import type { EditImageRequest, GenerateImageRequest, ImageInputFile, ImageResult } from "./index.ts";

/** Agnes's supported aspect ratios at the 1K tier; higher tiers scale both sides by an integer factor. */
export const AGNES_ASPECTS = [
  { ratio: "1:1", width: 1024, height: 1024 },
  { ratio: "3:4", width: 864, height: 1152 },
  { ratio: "4:3", width: 1152, height: 864 },
  { ratio: "16:9", width: 1312, height: 736 },
  { ratio: "9:16", width: 736, height: 1312 },
  { ratio: "2:3", width: 832, height: 1248 },
  { ratio: "3:2", width: 1248, height: 832 },
  { ratio: "21:9", width: 1568, height: 672 },
] as const;

export function agnesAspectFor(aspectRatio: number) {
  const target = Math.log(aspectRatio > 0 ? aspectRatio : 1);
  return AGNES_ASPECTS.reduce((best, a) =>
    Math.abs(Math.log(a.width / a.height) - target) < Math.abs(Math.log(best.width / best.height) - target) ? a : best,
  );
}

/** How the project's image quality maps to Agnes size tiers. */
export function agnesTierFor(quality: string) {
  switch (quality.toLowerCase()) {
    case "high":
      return { size: "3K", factor: 3 } as const;
    case "medium":
    case "auto":
      return { size: "2K", factor: 2 } as const;
    default:
      return { size: "1K", factor: 1 } as const;
  }
}

type AgnesResponse = { data?: { b64_json?: string; url?: string }[] };

const dataUri = (f: ImageInputFile) => `data:${f.mime};base64,${Buffer.from(f.data).toString("base64")}`;

/**
 * Agnes AI image models (agnes-image-2.5-flash): one /images/generations endpoint for text-to-image and image-to-image.
 * Inputs go as data URIs in extra_body.image; output is requested as base64. The API has no `quality` or `mask` field.
 */
export class AgnesImageProvider extends JsonImageProvider {
  readonly provider = "agnes";
  protected readonly label = "Agnes";
  private readonly defaultQuality: string;

  constructor(opts: BaseOpts & { quality: string }) {
    super(opts);
    this.defaultQuality = opts.quality;
  }

  sizeFor(aspectRatio: number): SizeOption {
    const a = agnesAspectFor(aspectRatio);
    const { factor } = agnesTierFor(this.defaultQuality);
    return { width: a.width * factor, height: a.height * factor };
  }

  private usage(): ImageResult["usage"] {
    return {
      textInputTokens: 0,
      imageInputTokens: 0,
      imageOutputTokens: 0,
      cachedInputTokens: 0,
      raw: {},
    };
  }

  async generate(input: GenerateImageRequest) {
    const tier = agnesTierFor(input.quality ?? this.defaultQuality);
    const ratio = agnesAspectFor(input.aspectRatio).ratio;
    const refs = input.references;
    const payload = refs.length
      ? {
          model: this.model,
          prompt: input.prompt,
          size: tier.size,
          ratio,
          extra_body: { image: refs.map(dataUri), response_format: "b64_json" },
        }
      : {
          model: this.model,
          prompt: input.prompt,
          size: tier.size,
          ratio,
          return_base64: true,
        };
    const r = await this.post<AgnesResponse>("/images/generations", payload, input.signal);
    return this.finish(
      r.json.data?.[0]?.b64_json,
      { ...r, endpoint: "/images/generations", referenceCount: refs.length, quality: tier.size },
      this.usage(),
    );
  }

  async edit(input: EditImageRequest): Promise<ImageResult> {
    if (input.mask)
      throw new ProviderError(this.provider, "invalid_request", "Agnes image API does not support masked edits", {
        retryable: false,
      });
    const { width, height } = await probeImage(input.target.data);
    const tier = agnesTierFor(input.quality ?? this.defaultQuality);
    const ratio = agnesAspectFor(width / height).ratio;
    const images = [input.target, ...input.references].map(dataUri);
    const r = await this.post<AgnesResponse>(
      "/images/generations",
      {
        model: this.model,
        prompt: input.prompt,
        size: tier.size,
        ratio,
        extra_body: { image: images, response_format: "b64_json" },
      },
      input.signal,
    );
    return this.finish(
      r.json.data?.[0]?.b64_json,
      { ...r, endpoint: "/images/generations", referenceCount: input.references.length, quality: tier.size },
      this.usage(),
    );
  }
}
