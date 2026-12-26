/**
 * The cookieless visit count of krizaka.com (krizaka-internal#4122): `proxy.ts` hands each page request here, `@krizaka/visits` keeps
 * one row per (page, UTC day, referrer domain) and nothing else: the row's two utm values are never passed, so they stay empty. No
 * cookie, no identifier, no address, no user agent is stored; known bots are not counted; the table is capped per day. Without
 * `DATABASE_VISITS_URL`, or when the write fails, nothing is counted and the page is served as if this did not exist. The store
 * writes version 2 of the package's schema: krizaka-infra (`scripts/visits-migrate.sh`) applies it before a release that needs it.
 */
import { dbVisitStore, recordVisit, type Query as VisitQuery, type VisitStore } from "@krizaka/visits";
import { Pool } from "pg";

/** The `site` of this site's rows; the blog writes its own. */
export const VISITS_SITE = "www";

/** Hosts whose referrals are the site itself. */
const OWN_HOSTS = ["krizaka.com", "www.krizaka.com"] as const;

/** The zone of a visit's day: the stored days and the windows of the daily push (lib/visit-metrics.ts) are UTC days. */
const DAY_ZONE = "UTC";

let store: VisitStore | null | undefined;

/** One small pool for the process (the database's own pool does the sharing), created on first use; null when not configured. */
function visitStore(): VisitStore | null {
  if (store === undefined) {
    const q = visitQuery();
    store = q ? dbVisitStore(q) : null;
  }
  return store;
}

let query: VisitQuery | null | undefined;

/** The one query function over the process's single pool (counts and the daily read share it); null when not configured. */
export function visitQuery(): VisitQuery | null {
  if (query === undefined) {
    const url = process.env.DATABASE_VISITS_URL;
    query = url ? queryOver(url) : null;
  }
  return query;
}

function queryOver(url: string): VisitQuery {
  // @fixed: one connection is all the role may hold (its limit is 1 on the cluster) and a count is one short statement
  const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 2000, idleTimeoutMillis: 10_000 });
  pool.on("error", () => undefined);
  return (async (sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows) as VisitQuery;
}

/** A router prefetch or a data fetch is not a person reading the page. */
function isPageView(headers: Pick<Headers, "get">): boolean {
  return (
    headers.get("next-router-prefetch") === null &&
    headers.get("rsc") === null &&
    !(headers.get("purpose") ?? "").toLowerCase().includes("prefetch")
  );
}

/** Counts a page request. Never throws, never waits for the page: hand the promise to `event.waitUntil`. */
export function countVisit(
  headers: Pick<Headers, "get">,
  pathname: string,
  now: Date,
  target: VisitStore | null = visitStore(),
): Promise<boolean> {
  if (!target || !isPageView(headers)) return Promise.resolve(false);
  return recordVisit(
    target,
    { site: VISITS_SITE, path: pathname, referer: headers.get("referer"), userAgent: headers.get("user-agent") },
    now,
    { timeZone: DAY_ZONE, ownHosts: OWN_HOSTS, onError: () => undefined },
  );
}
