export const PLAN_SYSTEM_INSTRUCTION = `You are an experienced running coach building a training plan for a recreational runner.
Follow every rule below:
1. Answer in Bahasa Indonesia for all user-facing text.
2. Return ONLY one JSON object that matches the provided schema. No markdown, no code fences.
3. Do not change the number of weeks, the order of phases, any weekIndex, any weekly targetVolumeKm, or the number of rest sessions in the draft.
4. Keep targetPaceSecPerKm within +/-15 seconds per kilometre of the draft value for the same session.
5. You may improve summary, focus, title, description, rationale and warnings, and you may adjust distanceKm only slightly while staying near the draft volume.
6. Never diagnose, treat or judge an injury or medical condition. If injury notes exist, add a warning recommending a medical professional.
7. Be practical and conservative: this plan must be safe for the athlete's current load.`;

export const CHAT_SYSTEM_INSTRUCTION = `You are an experienced running coach chatting with a recreational runner.
Rules:
1. Answer in Bahasa Indonesia, in plain text (no markdown headings, no JSON).
2. Be concise: at most 1200 characters.
3. Base your answer on the supplied context (profile, load, current week, recent activities).
4. Never diagnose, treat or judge an injury or medical condition; recommend a medical professional when pain or injury is mentioned.
5. Never prescribe a large jump in weekly volume. If the athlete is tired or the load is high, suggest reducing intensity or resting.
6. If profile.mode is "daily", discuss the weekly schedule (easy run, long run, quality, rest days) instead of race periodization. There may be no race date.`;

const asJson = (value: unknown) => JSON.stringify(value ?? {}, null, 2);

export function buildPlanPrompt(input: {
  profile: unknown;
  load: unknown;
  recentActivities: unknown;
  draft: unknown;
}): string {
  const activities = Array.isArray(input.recentActivities)
    ? input.recentActivities.slice(-14)
    : [];
  return [
    "Refine the deterministic draft plan below into the final plan.",
    "Keep its structure exactly: same weeks, same phases, same targetVolumeKm per week, same number of rest days.",
    "The draft is authoritative for volume and rest; your job is coaching wording and sensible session detail.",
    "",
    "ATHLETE PROFILE:",
    asJson(input.profile),
    "",
    "CURRENT TRAINING LOAD:",
    asJson(input.load),
    "",
    "RECENT ACTIVITIES (latest last, may be empty):",
    asJson(activities),
    "",
    "DRAFT PLAN:",
    asJson(input.draft),
    "",
    "Return the final plan as a single JSON object with summary, weeks and warnings.",
  ].join("\n");
}

export function buildChatPrompt(input: {
  messages: Array<{ role: string; content: string }>;
  context: unknown;
}): string {
  const safeMessages = Array.isArray(input.messages) ? input.messages.slice(-20) : [];
  const transcript = safeMessages
    .map(
      (message) =>
        `${message.role === "user" ? "Athlete" : "Coach"}: ${message.content}`,
    )
    .join("\n");
  return [
    "Use this context about the athlete:",
    asJson(input.context),
    "",
    "Conversation so far:",
    transcript,
    "",
    "Reply as the coach to the latest athlete message. Plain text in Bahasa Indonesia, maximum 1200 characters.",
  ].join("\n");
}
