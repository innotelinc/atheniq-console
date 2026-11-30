import { getDb } from "@/lib/store";
import { fail, ok, preflight, text } from "@/lib/mobile-api";
import { bearerIdentity } from "@/lib/mobile-auth";
import { isPlus } from "@/lib/premium";

export const dynamic = "force-dynamic";

/**
 * The AI study coach — a Plus feature.
 *
 * It answers about the course in front of the learner, with the course's own
 * outcomes and module list as context, and refuses to invent grades, deadlines
 * or policy: those belong to the registrar. Without a configured gateway it
 * answers from a deterministic study plan, so a deployment with no model key
 * still gives the learner something true rather than an error.
 */
const SYSTEM = `You are the study coach for AthenIQ Institute, an online university.
Answer in at most 150 words of plain prose, with no markdown headings and no lists
longer than four items. Use only the course context in the user's message. If the
question is not about that course, say so in one sentence and name the closest lesson
that is. Never invent a grade, a deadline, a fee or a policy: those belong to the
registrar, and you say so when asked.`;

async function askModel(
  settings: { baseUrl: string; apiKey: string; model: string },
  question: string,
  context: string,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`${settings.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${settings.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0.3,
        max_tokens: 400,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `${context}\n\nQuestion: ${question}` },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const answer = body.choices?.[0]?.message?.content?.trim();
    return answer ? answer.slice(0, 1600) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** A true study plan, built from the course record rather than from a model. */
function studyPlan(course: { title: string; modules: { title: string; summary: string }[] }): string {
  const steps = course.modules
    .slice(0, 4)
    .map((module, index) => `${index + 1}. ${module.title}: ${module.summary}`)
    .join("\n");
  return `A plan for ${course.title}, from the course record:\n\n${steps}\n\nStart with the module you could least explain from memory, read its first lesson, then say the idea out loud in one sentence. Marks, deadlines and extensions are the registrar's, so ask them rather than this app.`;
}

export async function POST(request: Request) {
  const identity = bearerIdentity(request);
  if (!identity) return fail("Sign in to use the study coach.", 401);
  if (identity.role !== "learner") return fail("The study coach belongs to learner accounts.", 403);

  const db = getDb();
  const learner = db.learners.find((item) => item.id === identity.sub);
  if (!learner) return fail("That learner account no longer exists.", 401);
  if (!isPlus(db, learner.id)) {
    return fail("AthenIQ Plus unlocks the study coach.", 402, { upgrade: "plus" });
  }

  let body: { question?: unknown; courseId?: unknown; lessonId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail("Send a JSON body.");
  }
  const question = text(body.question, 600);
  if (question.length < 4) return fail("Ask a question of at least a few words.");

  const courseId = text(body.courseId, 120);
  const course = courseId
    ? db.courses.find((item) => item.id === courseId || item.key === courseId) ?? null
    : null;

  const context: string[] = [];
  if (course) {
    context.push(`Course: ${course.code} ${course.title}`);
    context.push(`Summary: ${course.summary}`);
    context.push(`Outcomes: ${course.outcomes.join("; ")}`);
    context.push(
      `Modules: ${course.modules
        .map((module) => `${module.title} (${module.lessons.map((lesson) => lesson.title).join(", ")})`)
        .join(" | ")}`,
    );
    const lessonId = text(body.lessonId, 120);
    const lesson = lessonId
      ? course.modules.flatMap((module) => module.lessons).find((item) => item.id === lessonId) ?? null
      : null;
    if (lesson) context.push(`Lesson in view: ${lesson.title} (${lesson.type}, ${lesson.minutes} min)`);
  } else {
    context.push("No course was named; answer about studying in general.");
  }

  const ai = db.settings.ai;
  const answer = ai.baseUrl && ai.apiKey ? await askModel(ai, question, context.join("\n")) : null;
  if (answer) return ok({ answer, source: "model" as const, courseId: course?.id ?? null });
  if (!course) {
    return fail("Name a course so the coach has something true to work from.", 422, { upgrade: null });
  }
  return ok({ answer: studyPlan(course), source: "rules" as const, courseId: course.id });
}

export function OPTIONS() {
  return preflight();
}
