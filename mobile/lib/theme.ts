/**
 * The institute's palette, taken from the registrar site's own stylesheet
 * (https://atheniq.institute/assets/styles.css) so the app and the site look
 * like one school. The brand left green behind: paper and ink, with the navy
 * signal for anything actionable, and the serif for display type.
 */
import { Platform } from "react-native";

export const colors = {
  canvas: "#f7f3ea",
  surface: "#fffdf8",
  surface2: "#efe9dc",
  surface3: "#e5ddcb",
  line: "rgba(18, 24, 31, 0.16)",
  lineStrong: "rgba(18, 24, 31, 0.34)",
  ink: "#12181f",
  soft: "#5b6470",
  /** 4.8:1 on the canvas; the dark palette's faint was 2.4:1 here. */
  faint: "#646d78",
  brand: "#1e3fa8",
  brandDeep: "#1a3489",
  brandSoft: "#e3e8f7",
  brass: "#8f6a24",
  good: "#1f6b45",
  warn: "#8a5a12",
  bad: "#8f2f2a",
  info: "#1e3fa8",
};

export const radius = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 };

/** 4-point spacing scale. */
export const space = (n: number) => n * 4;

/** The site sets headings in Iowan Old Style and body copy in the system sans. */
export const serif = Platform.select({ ios: "Iowan Old Style", default: "serif" });

export const type = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: "700" as const, letterSpacing: -0.5, fontFamily: serif },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "700" as const, letterSpacing: -0.3, fontFamily: serif },
  heading: { fontSize: 17, lineHeight: 23, fontWeight: "600" as const },
  body: { fontSize: 15.5, lineHeight: 24 },
  small: { fontSize: 13, lineHeight: 18 },
  tiny: { fontSize: 11, lineHeight: 14, letterSpacing: 0.6 },
};
