/**
 * The Institute's own record, as the public site publishes it.
 *
 * Courses come from the console (`lib/api.ts`). The institution — the intake
 * that is open, the programs and their fees, the commitments and the statistics
 * — belongs to the site, and the site publishes it at `/api/v1/institute`. The
 * app reads that record so a tab cannot advertise a deadline the site has
 * already passed.
 *
 * These types are the fields the Institute tab draws, deliberately and in that
 * order. The route serves the same set; a field the screen does not render is
 * not in either.
 *
 * `EXPO_PUBLIC_SITE_URL` points at another host (a staging site, a local run);
 * the default is the live one. Nothing here is authenticated: the route is
 * public and cached for five minutes.
 */
const RAW_SITE = process.env.EXPO_PUBLIC_SITE_URL || "https://atheniq.institute";
export const SITE_BASE = RAW_SITE.replace(/\/+$/, "");

export type ApplicationState = "open" | "before" | "after" | "not-accepting";

export interface InstituteProgram {
  slug: string;
  name: string;
  credential: string;
  level: string;
  duration: string;
  credits: number;
  tuition: number;
  tuitionUnit: "year" | "program";
  summary: string;
  /** The page on the site that teaches this program, e.g. `/academics/bsc-applied-ai`. */
  path: string;
}

export interface InstituteCycle {
  name: string;
  /** Decided by the site, from its own dates. The app only draws it. */
  state: ApplicationState;
  opens: string;
  priority: string;
  closes: string;
  starts: string;
}

export interface InstituteRecord {
  brand: { name: string; tagline: string };
  hero: { title: string; lede: string; note: string };
  admissions: { cycle: InstituteCycle };
  programs: InstituteProgram[];
  principles: { title: string; body: string }[];
  stats: { value: string; label: string }[];
  links: { admissions: string; apply: string; verify: string };
}

export async function institute(): Promise<InstituteRecord> {
  let response: Response;
  try {
    response = await fetch(`${SITE_BASE}/api/v1/institute`, { headers: { accept: "application/json" } });
  } catch {
    throw new Error("The Institute's site could not be reached. Check the connection and try again.");
  }

  const text = await response.text();
  let parsed: { ok?: boolean; data?: InstituteRecord; error?: string } = {};
  try {
    parsed = text ? (JSON.parse(text) as typeof parsed) : {};
  } catch {
    throw new Error("The Institute's site sent something unexpected. Try again.");
  }

  if (!response.ok || parsed.ok === false || !parsed.data) {
    throw new Error(parsed.error ?? `The Institute's site answered ${response.status}.`);
  }
  return parsed.data;
}

export function siteUrl(path: string): string {
  return `${SITE_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

/** The admissions line the site would print, from the state the site decided. */
export function intakeLine(cycle: InstituteCycle): string {
  if (cycle.state === "open") return `${cycle.name} applications are open until ${cycle.closes}`;
  if (cycle.state === "before") return `${cycle.name} applications open ${cycle.opens}`;
  if (cycle.state === "after") return `${cycle.name} applications closed ${cycle.closes}`;
  return "No intake is accepting applications at the moment";
}

export function feeLabel(program: Pick<InstituteProgram, "tuition" | "tuitionUnit">): string {
  const amount = `$${program.tuition.toLocaleString("en-US")}`;
  return program.tuitionUnit === "year" ? `${amount} a year` : `${amount} for the program`;
}
