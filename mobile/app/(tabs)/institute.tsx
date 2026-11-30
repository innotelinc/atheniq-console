import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Button, Card, Chip, Divider, ErrorNote, Loading, Muted, Screen } from "@/components/ui";
import {
  feeLabel,
  institute,
  intakeLine,
  siteUrl,
  type InstituteProgram,
  type InstituteRecord,
} from "@/lib/institute";
import { useSession } from "@/lib/session";
import { usePremium } from "@/lib/premium";
import { colors, radius, space, type } from "@/lib/theme";

/**
 * The Institute tab: the school's own record, read from its own site.
 *
 * Applying, program pages and verification happen on the web, where the forms
 * and the signing service already live; this screen is the honest summary a
 * phone can give — the intake that is open, the four programs and their fees,
 * and the one link that matters for each.
 */
export default function InstituteScreen() {
  const router = useRouter();
  const { learner } = useSession();
  const { isPlus } = usePremium();
  const [record, setRecord] = useState<InstituteRecord | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (mode: "first" | "refresh" = "first") => {
    if (mode === "refresh") setRefreshing(true);
    try {
      setRecord(await institute());
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The Institute's site could not be reached.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = (path: string) => {
    WebBrowser.openBrowserAsync(siteUrl(path)).catch(() => undefined);
  };

  if (loading) {
    return (
      <Screen>
        <View style={styles.content}>
          <Loading label="Reading the Institute" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load("refresh")} tintColor={colors.brand} />
        }
      >
        <View style={styles.brandRow}>
          <View style={styles.monogram}>
            <Text style={styles.monogramText}>A</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandName}>{record?.brand.name ?? "AthenIQ Institute"}</Text>
            <Text style={styles.brandTag}>{record?.brand.tagline ?? "Institute"}</Text>
          </View>
          {isPlus ? <Chip label="AthenIQ Plus" tone="brand" /> : null}
        </View>

        {error ? <ErrorNote message={error} /> : null}
        {/* The record is a read of a route that may not be deployed yet. When it
            is missing, the tab hands the learner back to the catalog rather than
            leaving an empty screen — Courses is what the app opens on. */}
        {error && !record ? (
          <>
            <Muted>The Institute's record is not published yet. Your courses are where you left them.</Muted>
            <Button label="Back to the courses" onPress={() => router.replace("/(tabs)/learn")} />
            <Button label="Try again" variant="ghost" onPress={() => load()} />
          </>
        ) : null}

        {record ? (
          <>
            <Text style={styles.hero}>{record.hero.title}</Text>
            <Text style={styles.heroNote}>{record.hero.lede}</Text>
            <Muted>{record.hero.note}</Muted>

            <Card style={styles.admissions}>
              <Text style={styles.cardEyebrow}>ADMISSIONS</Text>
              <Text style={styles.cardTitle}>{intakeLine(record.admissions.cycle)}</Text>
              <View style={styles.factGrid}>
                <Fact label="Priority deadline" value={record.admissions.cycle.priority} />
                <Fact label="Final deadline" value={record.admissions.cycle.closes} />
                <Fact label="Teaching starts" value={record.admissions.cycle.starts} />
                <Fact label="Application fee" value="None" />
              </View>
              <Button label="Begin an application" onPress={() => open(record.links.apply)} />
              <Button label="Admissions and fees" variant="ghost" onPress={() => open(record.links.admissions)} />
            </Card>

            <Text style={styles.section}>PROGRAMS</Text>
            {record.programs.map((program) => (
              <ProgramCard key={program.slug} program={program} onPress={() => open(program.path)} />
            ))}

            <Card style={{ gap: space(3) }}>
              <View style={styles.statsRow}>
                {record.stats.map((stat) => (
                  <View key={stat.label} style={styles.stat}>
                    <Text style={styles.statValue}>{stat.value}</Text>
                    <Text style={styles.statLabel}>{stat.label}</Text>
                  </View>
                ))}
              </View>
            </Card>

            <Text style={styles.section}>HOW THE INSTITUTE WORKS</Text>
            <Card style={{ paddingVertical: space(1) }}>
              {record.principles.map((principle, index) => (
                <View key={principle.title}>
                  {index > 0 ? <Divider /> : null}
                  <View style={styles.principle}>
                    <Text style={styles.principleIndex}>{String(index + 1).padStart(2, "0")}</Text>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.principleTitle}>{principle.title}</Text>
                      <Text style={styles.principleBody}>{principle.body}</Text>
                    </View>
                  </View>
                </View>
              ))}
            </Card>

            <Text style={styles.section}>VERIFY AN AWARD</Text>
            <Card style={{ gap: space(2.5) }}>
              <Text style={styles.cardTitle}>Every certificate and degree is signed, and anyone can check one.</Text>
              <Muted>
                Verification needs only the identifier on the award — ATH-XXXXXXXX. It shows the award, never anything
                else about the holder.
              </Muted>
              <Button label="Check a credential" variant="ghost" onPress={() => open(record.links.verify)} />
            </Card>

            {learner && !isPlus ? (
              <Card style={{ gap: space(2.5) }}>
                <Text style={styles.cardEyebrow}>ATHENIQ PLUS</Text>
                <Text style={styles.cardTitle}>The whole library offline, a study coach, and first review.</Text>
                <Muted>Certificate requests from Plus members are reviewed before the rest of the registrar's queue.</Muted>
                <Button label="See what Plus adds" variant="ghost" onPress={() => router.push("/premium")} />
              </Card>
            ) : null}

            <Button label="Open atheniq.institute" variant="quiet" onPress={() => open("/")} />
            <Muted>
              Programs, dates and awards are published by the Institute; courses and progress come from your
              registrar's record.
            </Muted>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

function ProgramCard({ program, onPress }: { program: InstituteProgram; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.9 }]}>
      <Card style={styles.program}>
        <View style={styles.programTop}>
          <Text style={styles.programLevel}>{program.level.toUpperCase()}</Text>
          <Chip label={`${program.credits} credits`} />
        </View>
        <Text style={styles.programTitle}>
          {program.credential} {program.name}
        </Text>
        <Text style={styles.programSummary} numberOfLines={3}>
          {program.summary}
        </Text>
        <Text style={styles.programMeta}>
          {program.duration} · {feeLabel(program)}
        </Text>
        <Text style={styles.programMore}>Program details →</Text>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: space(5), paddingBottom: space(16), gap: space(3.5) },
  brandRow: { flexDirection: "row", alignItems: "center", gap: space(3) },
  monogram: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: "rgba(16,185,129,0.14)",
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  monogramText: { color: colors.brand, fontWeight: "800", fontSize: 18 },
  brandName: { ...type.heading, color: colors.ink },
  brandTag: { ...type.tiny, color: colors.faint, textTransform: "uppercase", letterSpacing: 1 },
  hero: { ...type.display, color: colors.ink, marginTop: space(2) },
  heroNote: { ...type.body, color: colors.soft, marginTop: space(-1.5) },
  admissions: { gap: space(3) },
  cardEyebrow: { ...type.tiny, color: colors.brand, fontWeight: "700", letterSpacing: 1.2 },
  cardTitle: { ...type.title, color: colors.ink, fontSize: 19, lineHeight: 25 },
  factGrid: { flexDirection: "row", flexWrap: "wrap", gap: space(3) },
  fact: { flexBasis: "45%", flexGrow: 1, gap: 2 },
  factLabel: { ...type.tiny, color: colors.faint, textTransform: "uppercase", fontWeight: "700" },
  factValue: { ...type.small, color: colors.ink, fontWeight: "600" },
  section: { ...type.tiny, color: colors.faint, fontWeight: "700", letterSpacing: 1.2, marginTop: space(3) },
  program: { gap: space(2) },
  programTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  programLevel: { ...type.tiny, color: colors.brandSoft, letterSpacing: 1.2, fontWeight: "700" },
  programTitle: { ...type.title, color: colors.ink, fontSize: 20, lineHeight: 26 },
  programSummary: { ...type.small, color: colors.soft, lineHeight: 20 },
  programMeta: { ...type.small, color: colors.faint },
  programMore: { ...type.small, color: colors.brand, fontWeight: "700" },
  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: space(3) },
  stat: { flexBasis: "45%", flexGrow: 1 },
  statValue: { fontSize: 24, fontWeight: "700", color: colors.ink, letterSpacing: -0.5 },
  statLabel: { ...type.tiny, color: colors.faint, textTransform: "uppercase", fontWeight: "700", marginTop: 2 },
  principle: { flexDirection: "row", gap: space(3), paddingVertical: space(3) },
  principleIndex: { ...type.tiny, color: colors.brand, fontWeight: "700", width: 22, paddingTop: 3 },
  principleTitle: { ...type.heading, color: colors.ink, fontSize: 15.5 },
  principleBody: { ...type.small, color: colors.soft, lineHeight: 19 },
});
