import { getDb } from "@/lib/store";
import { fail, ok, preflight } from "@/lib/mobile-api";
import { bearerIdentity } from "@/lib/mobile-auth";
import { isPlus } from "@/lib/premium";

export const dynamic = "force-dynamic";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Study analytics — a Plus feature.
 *
 * Everything here is derived from enrollments and the catalog, so it is true
 * for a learner who has never opened the app on the web. Pace is lessons per
 * week since enrollment, not a guess about effort; "focus" is the modules with
 * the least completion, which is the one thing a list of percentages does not
 * say by itself.
 */
export async function GET(request: Request) {
  const identity = bearerIdentity(request);
  if (!identity) return fail("Sign in.", 401);
  if (identity.role !== "learner") return fail("Analytics belong to learner accounts.", 403);

  const db = getDb();
  const learner = db.learners.find((item) => item.id === identity.sub);
  if (!learner) return fail("That learner account no longer exists.", 401);
  if (!isPlus(db, learner.id)) {
    return fail("AthenIQ Plus unlocks study analytics.", 402, { upgrade: "plus" });
  }

  const now = new Date();
  const enrollments = db.enrollments.filter((item) => item.learnerId === learner.id);

  let lessonsDone = 0;
  let minutesRemaining = 0;
  let credits = 0;
  let lastStudiedAt: string | null = null;
  const focus: { courseId: string; course: string; module: string; percent: number }[] = [];

  const courses = enrollments
    .map((enrollment) => {
      const course = db.courses.find((item) => item.id === enrollment.courseId);
      if (!course) return null;
      const doneIds = new Set(enrollment.completedLessonIds);
      const lessons = course.modules.flatMap((module) => module.lessons);
      const done = lessons.filter((lesson) => doneIds.has(lesson.id)).length;
      const total = lessons.length;
      const percent = total ? Math.round((done / total) * 100) : 0;
      const weeks = Math.max(1, (now.getTime() - Date.parse(enrollment.enrolledAt)) / WEEK_MS);
      const pacePerWeek = Math.round((done / weeks) * 10) / 10;
      const remaining = lessons
        .filter((lesson) => !doneIds.has(lesson.id))
        .reduce((sum, lesson) => sum + lesson.minutes, 0);

      lessonsDone += done;
      minutesRemaining += remaining;
      if (enrollment.completedAt) credits += course.credits;
      if (!lastStudiedAt || enrollment.lastSeenAt > lastStudiedAt) lastStudiedAt = enrollment.lastSeenAt;

      for (const module of course.modules) {
        const moduleDone = module.lessons.filter((lesson) => doneIds.has(lesson.id)).length;
        const modulePercent = module.lessons.length
          ? Math.round((moduleDone / module.lessons.length) * 100)
          : 0;
        if (modulePercent < 100 && !enrollment.completedAt) {
          focus.push({ courseId: course.id, course: course.title, module: module.title, percent: modulePercent });
        }
      }

      return {
        id: course.id,
        code: course.code,
        title: course.title,
        percent,
        done,
        total,
        credits: course.credits,
        completedAt: enrollment.completedAt,
        enrolledAt: enrollment.enrolledAt,
        pacePerWeek,
        remainingMinutes: remaining,
        lastSeenAt: enrollment.lastSeenAt,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));

  focus.sort((a, b) => a.percent - b.percent);
  const daysSinceLastStudy = lastStudiedAt
    ? Math.max(0, Math.floor((now.getTime() - Date.parse(lastStudiedAt)) / (24 * 60 * 60 * 1000)))
    : null;

  return ok({
    generatedAt: now.toISOString(),
    totals: {
      enrolled: courses.length,
      active: courses.filter((item) => !item.completedAt).length,
      completed: courses.filter((item) => item.completedAt).length,
      credits,
      lessonsDone,
      minutesRemaining,
      daysSinceLastStudy,
    },
    courses: courses.slice(0, 8),
    focus: focus.slice(0, 3),
    note:
      daysSinceLastStudy === null
        ? "Start reading and this page fills in."
        : daysSinceLastStudy > 7
          ? "It has been a while. One lesson restarts the habit."
          : null,
  });
}

export function OPTIONS() {
  return preflight();
}
