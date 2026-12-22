import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import { ApiError, handleError } from "./http.ts";

function appWithThrow(error: Error) {
  const app = new Hono<AppEnv>();
  app.onError(handleError);
  app.get("/boom", () => {
    throw error;
  });
  return app;
}

describe("error responses follow the request language", () => {
  test("a thrown ApiError comes back in Chinese for x-om-lang: zh", async () => {
    const res = await appWithThrow(new ApiError(404, "not_found", "Chapter not found")).request("/boom", {
      headers: { "x-om-lang": "zh" },
    });
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { message: string } }).error.message).toBe("未找到章节");
  });

  test("the same error stays English with no language header", async () => {
    const res = await appWithThrow(new ApiError(404, "not_found", "Chapter not found")).request("/boom");
    expect(((await res.json()) as { error: { message: string } }).error.message).toBe("Chapter not found");
  });

  test("a ZodError's message and issues are Chinese for Accept-Language: zh-CN", async () => {
    const schema = z.object({ name: z.string() });
    let error: Error | null = null;
    try {
      schema.parse({});
    } catch (e) {
      error = e as Error;
    }
    const res = await appWithThrow(error!).request("/boom", { headers: { "accept-language": "zh-CN,en;q=0.5" } });
    const body = (await res.json()) as { error: { message: string; details: { message: string }[] } };
    expect(body.error.message).toBe("输入无效");
    expect(body.error.details[0]!.message).toBe("输入无效：应为 string，实际为 undefined");
  });
});
