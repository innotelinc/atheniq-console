import { useCallback, useEffect, useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Body, Button, Card, Chip, Divider, ErrorNote, Muted, Screen } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { usePremium } from "@/lib/premium";
import { storePackages, type StorePackage } from "@/lib/purchases";
import { useSession } from "@/lib/session";
import { colors, space, type } from "@/lib/theme";

const BENEFITS = [
  ["The whole library, offline", "Keep every course you are enrolled in on the phone, not just one."],
  ["AI study coach", "Ask about the lesson in front of you; the coach answers from the course record."],
  ["Study analytics", "Pace, what is left, and the modules that need another pass."],
  ["Priority registrar review", "Certificate requests from members are queued first."],
] as const;

const FALLBACK_PLANS = [
  { id: "institute.atheniq.plus.monthly", label: "AthenIQ Plus · monthly", period: "month" },
  { id: "institute.atheniq.plus.yearly", label: "AthenIQ Plus · yearly", period: "year" },
];

export default function PremiumScreen() {
  const router = useRouter();
  const { learner } = useSession();
  const { premium, isPlus, available, buy, restore, purchasing } = usePremium();
  const [packages, setPackages] = useState<StorePackage[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    storePackages()
      .then(setPackages)
      .catch(() => setPackages([]));
  }, []);

  const purchase = useCallback(
    async (productId: string) => {
      setError("");
      setNotice("");
      try {
        const result = await buy(productId);
        if (result.cancelled) setNotice("Purchase cancelled. Nothing was charged.");
        else setNotice("Welcome to AthenIQ Plus. Everything below is unlocked.");
      } catch (caught) {
        setError(errorMessage(caught));
      }
    },
    [buy],
  );

  const restorePurchases = useCallback(async () => {
    setError("");
    setNotice("");
    setRestoring(true);
    try {
      await restore();
      setNotice("Purchases restored.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setRestoring(false);
    }
  }, [restore]);

  const manage = () => {
    const url =
      Platform.OS === "ios"
        ? "https://apps.apple.com/account/subscriptions"
        : "https://play.google.com/store/account/subscriptions";
    Linking.openURL(url).catch(() => undefined);
  };

  const plans = (premium?.products ?? FALLBACK_PLANS).map((plan) => ({
    ...plan,
    price: packages.find((item) => item.productId === plan.id)?.priceString ?? null,
  }));

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>ATHENIQ PLUS</Text>
        <Text style={styles.title}>{isPlus ? "You are a member" : "Study further, on the phone"}</Text>
        <Muted>
          The app stays free: browse, enroll, read every lesson, keep your progress and collect
          certificates. Plus adds the things that make a phone a study tool.
        </Muted>

        {premium?.status === "expired" && !isPlus ? (
          <Card><Body>Your Plus membership has ended. Your courses, progress and certificates are untouched.</Body></Card>
        ) : null}

        {error ? <ErrorNote message={error} /> : null}
        {notice ? <Muted>{notice}</Muted> : null}

        {isPlus ? (
          <Card style={{ gap: space(2) }}>
            <View style={styles.row}>
              <Text style={styles.planName}>AthenIQ Plus</Text>
              <Chip label={premium?.status === "granted" ? "Granted" : "Active"} tone="brand" />
            </View>
            {premium?.expiresAt ? (
              <Muted>Renews or ends {new Date(premium.expiresAt).toLocaleDateString()}.</Muted>
            ) : (
              <Muted>This membership does not expire.</Muted>
            )}
            <Divider />
            <Button label="Manage subscription" variant="ghost" onPress={manage} />
          </Card>
        ) : null}

        <Card style={{ gap: space(3) }}>
          {BENEFITS.map(([title, detail]) => (
            <View key={title} style={{ gap: space(0.5) }}>
              <Text style={styles.benefitTitle}>{title}</Text>
              <Muted>{detail}</Muted>
            </View>
          ))}
        </Card>

        {!isPlus ? (
          <Card style={{ gap: space(2.5) }}>
            {plans.map((plan) => (
              <View key={plan.id} style={{ gap: space(1.5) }}>
                <View style={styles.row}>
                  <Text style={styles.planName}>{plan.period === "year" ? "Yearly" : "Monthly"}</Text>
                  <Text style={styles.price}>{plan.price ?? (plan.period === "year" ? "Annual" : "Monthly")}</Text>
                </View>
                <Button
                  label={plan.price ? `Subscribe · ${plan.price}` : "Subscribe"}
                  onPress={() => purchase(plan.id)}
                  loading={purchasing === plan.id}
                  disabled={!learner || Boolean(purchasing)}
                />
              </View>
            ))}
            {!available || !premium?.storeConfigured ? (
              <Muted>
                Subscriptions open in the App Store and Play Store builds. This build cannot take a
                payment.
              </Muted>
            ) : null}
            <Muted>
              Payment is charged to your store account at confirmation. A subscription renews unless
              it is cancelled at least 24 hours before the period ends. Manage or cancel it in your
              store account.
            </Muted>
            <Divider />
            <Button
              label="Restore purchases"
              variant="ghost"
              onPress={restorePurchases}
              loading={restoring}
              disabled={!learner}
            />
            <View style={styles.legal}>
              <Text style={styles.legalLink} onPress={() => WebBrowser.openBrowserAsync("https://atheniq.institute/terms")}>
                Terms of use
              </Text>
              <Text style={styles.legalDot}>·</Text>
              <Text style={styles.legalLink} onPress={() => WebBrowser.openBrowserAsync("https://atheniq.institute/privacy")}>
                Privacy policy
              </Text>
            </View>
          </Card>
        ) : null}

        <Button label="Back" variant="quiet" onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space(5), paddingBottom: space(16), gap: space(3.5) },
  eyebrow: { ...type.tiny, color: colors.brand, fontWeight: "700", letterSpacing: 1.4 },
  title: { ...type.display, fontSize: 27, lineHeight: 32, color: colors.ink },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(2) },
  planName: { ...type.heading, color: colors.ink },
  price: { ...type.small, color: colors.brandSoft, fontWeight: "700" },
  benefitTitle: { ...type.heading, color: colors.ink, fontSize: 15.5 },
  legal: { flexDirection: "row", justifyContent: "center", gap: space(2) },
  legalLink: { ...type.small, color: colors.info, textDecorationLine: "underline" },
  legalDot: { ...type.small, color: colors.faint },
});
