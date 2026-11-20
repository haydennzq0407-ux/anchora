import { NextResponse } from "next/server";
import { z } from "zod";

const uuidSchema = z.uuid();

/** 是否是合法的 UUID（与 grading.ts 的 SubmitSchema 使用同一套 zod 规则） */
export function isUuid(value: unknown): value is string {
  return uuidSchema.safeParse(value).success;
}

/** API 路由统一的错误响应：{ success: false, error } */
export function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}
