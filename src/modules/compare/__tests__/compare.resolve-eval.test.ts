import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { classifyMarketplaceIntent } from "@modules/compare/compare.insights";
import {
  SCORER_VERSION,
  scoreMarketplaceLanes,
  type LaneProbeDetail,
  type MarketplaceLaneProbeMap,
} from "@modules/compare/compare.routing";

type EvalExpected = {
  destination: "pulse" | "picker" | "handoff" | "clarify" | "empty";
  primaryLane?: string;
  allowClarify?: boolean;
  confidenceBand?: Array<"high" | "medium" | "low">;
  trackedItemId?: number | null;
};

type EvalCase = {
  id: string;
  layer: "hub" | "marketplace";
  q: string;
  intent?: "inputs" | "equipment" | "general";
  expected: EvalExpected;
  probes?: MarketplaceLaneProbeMap;
  rationale: string;
};

type EvalFixture = {
  meta: {
    version: string;
    scorerVersion: string;
    baseline: Record<string, unknown>;
  };
  cases: EvalCase[];
};

const fixturePath = join(import.meta.dir, "../fixtures/resolve-eval.v1.json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as EvalFixture;

function destinationOk(actual: string, expected: EvalExpected): boolean {
  if (actual === expected.destination) return true;
  if (expected.allowClarify && actual === "clarify") return true;
  // Soft: handoff allowed when expected clarify (deterministic winner ok)
  if (expected.destination === "clarify" && actual === "handoff" && expected.allowClarify) {
    return true;
  }
  return false;
}

function laneOk(
  actualLane: string | undefined,
  expected: EvalExpected,
  actualDest: string,
): boolean {
  if (!expected.primaryLane) return true;
  if (actualDest === "clarify" || actualDest === "empty") return true;
  return actualLane === expected.primaryLane;
}

describe("resolve eval v1 (fixture probes)", () => {
  test("fixture meta matches scorer", () => {
    expect(fixture.meta.version).toBe("v1");
    expect(fixture.meta.scorerVersion).toBe(SCORER_VERSION);
    expect(fixture.cases.length).toBeGreaterThanOrEqual(40);
  });

  test("marketplace cases: route metrics + no critical regressions", () => {
    const marketplace = fixture.cases.filter((c) => c.layer === "marketplace" && c.probes);
    expect(marketplace.length).toBeGreaterThanOrEqual(30);

    let routeHits = 0;
    let clarifyCount = 0;
    let falseHandoff = 0;
    let hubFalsePositive = 0;
    const failures: string[] = [];

    for (const c of marketplace) {
      const intent = c.intent ?? classifyMarketplaceIntent(c.q);
      const routed = scoreMarketplaceLanes(c.q, c.probes as MarketplaceLaneProbeMap, intent);

      if (routed.destination === "clarify") clarifyCount += 1;
      if (routed.destination === "pulse" || routed.destination === "picker") {
        hubFalsePositive += 1;
      }

      const destPass = destinationOk(routed.destination, c.expected);
      const lanePass = laneOk(routed.primaryLane, c.expected, routed.destination);
      const confPass =
        !c.expected.confidenceBand ||
        c.expected.confidenceBand.includes(routed.confidence);

      if (destPass && lanePass && confPass) {
        routeHits += 1;
      } else {
        failures.push(
          `${c.id}: got dest=${routed.destination} lane=${routed.primaryLane ?? "-"} conf=${routed.confidence} scores=${JSON.stringify(routed.scores.slice(0, 3))}`,
        );
      }

      if (
        routed.destination === "handoff" &&
        c.expected.primaryLane &&
        routed.primaryLane &&
        routed.primaryLane !== c.expected.primaryLane &&
        !c.expected.allowClarify
      ) {
        falseHandoff += 1;
      }
    }

    const n = marketplace.length;
    const routeAccuracy = routeHits / n;
    const clarifyRate = clarifyCount / n;
    const falseHandoffRate = falseHandoff / n;

    // Reporter (CI-visible)
    console.log(
      JSON.stringify(
        {
          scorerVersion: SCORER_VERSION,
          marketplaceCases: n,
          routeAccuracy: Number(routeAccuracy.toFixed(3)),
          clarifyRate: Number(clarifyRate.toFixed(3)),
          falseHandoffRate: Number(falseHandoffRate.toFixed(3)),
          hubFalsePositiveRate: hubFalsePositive / n,
          failures,
        },
        null,
        2,
      ),
    );

    expect(hubFalsePositive).toBe(0);
    expect(routeAccuracy).toBeGreaterThanOrEqual(0.85);
    expect(falseHandoffRate).toBeLessThanOrEqual(0.1);
    expect(failures).toEqual([]);
  });

  test("hub cases are catalogued (not scored offline)", () => {
    const hub = fixture.cases.filter((c) => c.layer === "hub");
    expect(hub.length).toBeGreaterThanOrEqual(5);
    for (const c of hub) {
      expect(["pulse", "picker"]).toContain(c.expected.destination);
      expect(c.probes).toBeUndefined();
    }
  });

  test("probe shape includes v2 fields", () => {
    const sample = fixture.cases.find((c) => c.probes)?.probes?.products as LaneProbeDetail;
    expect(sample).toBeTruthy();
    expect(typeof sample.exactMatchCount).toBe("number");
    expect(typeof sample.containsMatchCount).toBe("number");
    expect(typeof sample.freshCount).toBe("number");
  });
});
