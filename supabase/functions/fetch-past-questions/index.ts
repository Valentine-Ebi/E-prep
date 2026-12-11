import { authenticatedUser, adminClient, json, normalizeExamType } from "../_shared/billing.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return json({});
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const user = await authenticatedUser(request);
  if (!user) return json({ error: "Sign in to continue." }, 401);

  let body: { examType?: unknown; subject?: unknown; year?: unknown };
  try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }
  const examType = normalizeExamType(body.examType);
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const year = String(body.year ?? "");
  const yearNumber = Number(year);
  if (!examType || !subject || !Number.isInteger(yearNumber) || yearNumber < 1 || yearNumber > new Date().getFullYear() + 1) {
    return json({ error: "Choose a supported exam, subject, and year." }, 400);
  }

  const db = adminClient();
  const { data: entitlements, error } = await db.from("exam_entitlements")
    .select("exam_type")
    .eq("user_id", user.id)
    .gt("expires_at", new Date().toISOString());
  if (error) return json({ error: "Could not verify exam access." }, 500);
  if (entitlements?.length) {
    if (!entitlements.some((item) => item.exam_type === examType)) {
      return json({ error: "Subscribe to this exam to unlock its past questions.", code: "EXAM_ACCESS_REQUIRED", examType }, 403);
    }
  } else {
    const { data: choice, error: choiceError } = await db.from("trial_choices")
      .select("trial_eligible").eq("user_id", user.id).maybeSingle();
    if (choiceError) return json({ error: "Could not verify trial access." }, 500);
    const trialEndsAt = Date.parse(user.created_at) + 3 * 24 * 60 * 60 * 1000;
    if (!choice?.trial_eligible || !Number.isFinite(trialEndsAt) || Date.now() >= trialEndsAt) {
      return json({ error: "Subscribe to this exam to unlock its past questions.", code: "EXAM_ACCESS_REQUIRED", examType }, 403);
    }
  }

  const apiToken = Deno.env.get("PAST_QUESTIONS_API_TOKEN");
  if (!apiToken) return json({ error: "Past-question service is not configured." }, 503);
  const upstreamExamType = examType === "jamb" ? "utme" : examType.replaceAll("_", "-");
  const url = new URL("https://past-questions-api.onrender.com/api/questions");
  url.searchParams.set("examYear", year);
  url.searchParams.set("examType", upstreamExamType);
  url.searchParams.set("subject", subject);

  const upstream = await fetch(url, { headers: { Accept: "application/json", Authorization: `Bearer ${apiToken}` } });
  const payload = await upstream.json().catch(() => null);
  return json(payload ?? { error: "Past-question service returned an invalid response." }, upstream.status);
});
