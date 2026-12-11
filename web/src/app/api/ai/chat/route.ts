import { chat } from "@/server/ai";
import { badRequest, errorResponse } from "@/server/http";
import { isKey, isObject } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 4000;
const MAX_REPLY_CHARS = 1200;
const ROLES = new Set(["user", "assistant", "model"]);

export async function POST(request: Request) {
  try {
    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw badRequest("Body JSON tidak valid");
    }

    if (!isKey(body.key)) throw badRequest("Body key tidak valid");

    const messages = body.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
      throw badRequest("messages harus array dan tidak boleh kosong");
    }
    if (messages.length > MAX_MESSAGES) {
      throw badRequest(`messages maksimal ${MAX_MESSAGES} pesan`);
    }

    const cleanMessages: Array<{ role: string; content: string }> = [];
    for (const [index, message] of messages.entries()) {
      if (!isObject(message)) {
        throw badRequest(`messages[${index}] harus berupa object`);
      }
      if (!ROLES.has(String(message.role))) {
        throw badRequest(`messages[${index}].role harus user, assistant, atau model`);
      }
      if (typeof message.content !== "string" || message.content.trim() === "") {
        throw badRequest(`messages[${index}].content harus string tidak kosong`);
      }
      if (message.content.length > MAX_MESSAGE_CHARS) {
        throw badRequest(
          `messages[${index}].content maksimal ${MAX_MESSAGE_CHARS} karakter`,
        );
      }
      cleanMessages.push({ role: String(message.role), content: message.content });
    }

    const context = isObject(body.context) ? body.context : {};
    const model = typeof body.model === "string" ? body.model : undefined;
    const { reply } = await chat({ messages: cleanMessages, context, model });

    return Response.json({ reply: String(reply).slice(0, MAX_REPLY_CHARS) });
  } catch (error) {
    return errorResponse(error);
  }
}
