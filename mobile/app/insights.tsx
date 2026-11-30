import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Body, Button, Card, Divider, ErrorNote, Muted, ProgressBar, Screen, Stat } from "@/components/ui";
import { ApiError, api, errorMessage, type Insights } from "@/lib/api";
import { usePremium } from "@/lib/premium";
import { useSession } from "@/lib/session";
import { colors, space, type } from "@/lib/theme";

export default function InsightsScreen() {
  const router = useRouter();
  const { learner } = useSession();
  const { isPlus } = usePremium();
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);

  const load = useCallback(async () => {
    if (!learner) return;
    try {
      setData(await api.insights(learner.token));
      setLocked(false);
      setError("");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) setLocked(true);
      else setError(errorMessage(caught));
    }
  }, [learner]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!learner) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>INSIGHTS</Text>
          <Text style={styles.title}>See the shape of your study</Text>
          <Button label="Sign in" onPress={() => router.push("/sign-in")} />
        </ScrollView>
      </Screen>
    );
  }

  if (locked || !isPlus) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>INSIGHTS</Text>
          <Text style={styles.title}>Pace, focus, and what is left</Text>
          <Card>
            <Body>
              Insights show how many lessons a week you are finishing, how much reading remains, and
              the modules that need another pass. Part of AthenIQ Plus.
            </Body>
          </Card>
          <Button label="See AthenIQ Plus" onPress={() => router.push("/premium")} />
          <Button label="Back" variant="quiet" onPress={() => router.back()} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>INSIGHTS</Text>
        <Text style={styles.title}>Your study, in numbers</Text>
        {error ? <ErrorNote message={error} /> : null}

        {data ? (
          <>
            <Card style={{ gap: space(3) }}>
              <View style={styles.row}>
                <Stat label="Lessons done" value={data.totals.lessonsDone} />
                <Stat label="Minutes left" value={data.totals.minutesRemaining} />
              </View>
              <Divider />
              <View style={styles.row}>
                <Stat label="Active" value={data.totals.active} />
                <Stat label="Credits" value={data.totals.credits} />
              </View>
            </Card>

            {data.note ? <Muted>{data.note}</Muted> : null}

            {data.courses.length ? (
              <>
                <Text style={styles.section}>COURSES</Text>
                {data.courses.map((course) => (
                  <Card key={course.id} style={{ gap: space(1.5) }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.code}>{course.code}</Text>
                      <Text style={styles.percent}>{course.percent}%</Text>
                    </View>
                    <Text style={styles.courseTitle}>{course.title}</Text>
                    <ProgressBar percent={course.percent} />
                    <Muted>
                      {course.done} of {course.total} lessons · {course.pacePerWeek}/week ·{" "}
                      {course.remainingMinutes} min left
                    </Muted>
                  </Card>
                ))}
              </>
            ) : null}

            {data.focus.length ? (
              <>
                <Text style={styles.section}>NEEDS ANOTHER PASS</Text>
                {data.focus.map((item) => (
                  <Card key={`${item.courseId}-${item.module}`} style={{ gap: space(1) }}>
                    <Text style={styles.courseTitle}>{item.module}</Text>
                    <Muted>
                      {item.course} · {item.percent}% complete
                    </Muted>
                  </Card>
                ))}
              </>
            ) : null}
          </>
        ) : (
          <Muted>Loading your insights…</Muted>
        )}

        <Button label="Back" variant="quiet" onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space(5), paddingBottom: space(16), gap: space(3.5) },
  eyebrow: { ...type.tiny, color: colors.brand, fontWeight: "700", letterSpacing: 1.4 },
  title: { ...type.display, fontSize: 27, lineHeight: 32, color: colors.ink },
  row: { flexDirection: "row", gap: space(3) },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  section: { ...type.tiny, color: colors.faint, fontWeight: "700", letterSpacing: 1.2, marginTop: space(3) },
  code: { ...type.tiny, color: colors.brandSoft, fontWeight: "700", letterSpacing: 1 },
  percent: { ...type.small, color: colors.soft, fontWeight: "700" },
  courseTitle: { ...type.heading, color: colors.ink },
});
