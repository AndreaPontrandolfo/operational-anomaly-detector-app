import { describe, expect, test } from "vitest";
import type {
  Anomaly,
  DataQualityReport,
  RuleThresholds,
  SynthesisContent,
} from "./schemas";
import { type SynthesisContext, verifySynthesis } from "./verifySynthesis";

const causalPhrases = [
  "appears to be",
  "attack",
  "because",
  "bug",
  "caused by",
  "compromised",
  "due to",
  "fraud",
  "fraudulent",
  "implies",
  "indicates",
  "likely",
  "outage",
  "possibly",
  "probably",
  "suggests",
] as const;

const numberThresholds: RuleThresholds = {
  abnormalHardCap: 10_000,
  duplicateWindowSeconds: 60,
  eventWindowMinutes: 9,
  failureWindowMinutes: 20,
  madMultiplier: 6,
  maxEventsInWindow: 8,
  minFailuresInWindow: 4,
  minSampleSize: 12,
};

const buildDataQuality = (
  overrides: Pick<
    DataQualityReport,
    "malformedCount" | "totalRows" | "validRows"
  > &
    Partial<Pick<DataQualityReport, "issueCountsByReason" | "malformedRows">>,
): DataQualityReport => {
  return {
    detectedHeaders: [
      "event_id",
      "timestamp",
      "account_id",
      "amount",
      "currency",
      "status",
    ],
    issueCountsByReason: overrides.issueCountsByReason ?? {},
    mappedAliases: {},
    malformedCount: overrides.malformedCount,
    malformedRows: overrides.malformedRows ?? [],
    totalRows: overrides.totalRows,
    validRows: overrides.validRows,
  };
};

const buildAnomaly = (
  overrides: Partial<Anomaly> & Pick<Anomaly, "id" | "rule">,
): Anomaly => {
  return {
    accountId: "ACC-1004",
    eventIds: ["EVT-2041", "EVT-2042"],
    evidenceRows: [
      {
        accountId: "ACC-1004",
        amount: 20,
        currency: "USD",
        eventId: "EVT-2041",
        lineNumber: 8,
        status: "completed",
        timestamp: "2099-11-27T16:45:22.000Z",
      },
      {
        accountId: "ACC-1004",
        amount: 20,
        currency: "USD",
        eventId: "EVT-2042",
        lineNumber: 9,
        status: "completed",
        timestamp: "2099-11-27T16:45:22.000Z",
      },
    ],
    measuredValue: 15200,
    metadata: {},
    rowNumbers: [8, 9],
    severity: "high",
    summary: "Measured value crossed the configured threshold.",
    thresholdValue: 10_000,
    timestampEnd: "2099-11-27T16:45:22.000Z",
    timestampStart: "2099-11-27T16:45:22.000Z",
    title: "Threshold crossed",
    unit: "USD",
    ...overrides,
  };
};

const numberContext = (): SynthesisContext => {
  return {
    anomalies: [
      buildAnomaly({ id: "ANM-001", rule: "ABNORMAL_TRANSACTION" }),
      buildAnomaly({
        accountId: "ACC-2008",
        eventIds: ["EVT-3090", "EVT-3091"],
        id: "ANM-002",
        measuredValue: 640,
        rowNumbers: [21, 23],
        rule: "ABNORMAL_TRANSACTION",
        thresholdValue: 70,
      }),
    ],
    dataQuality: buildDataQuality({
      malformedCount: 0,
      totalRows: 40,
      validRows: 40,
    }),
    runName: "Formatted number fixture",
    thresholds: numberThresholds,
  };
};

const singleAnomalyContext = (): SynthesisContext => {
  return {
    anomalies: [
      buildAnomaly({
        id: "ANM-001",
        measuredValue: 2,
        rule: "DUPLICATE_TRANSACTION",
        severity: "low",
        thresholdValue: 60,
        unit: "events",
      }),
    ],
    dataQuality: buildDataQuality({
      malformedCount: 0,
      totalRows: 10,
      validRows: 10,
    }),
    runName: "Single anomaly fixture",
    thresholds: numberThresholds,
  };
};

const groundedContent = (
  statement: string,
  anomalyIds: readonly string[],
): SynthesisContent => {
  return {
    data_limitations: [],
    hypotheses: [
      {
        hypothesis: "Review the cited rows against the account history.",
        related_anomaly_ids: [...anomalyIds],
        suggested_check: "Open the cited rows and confirm the measured value.",
      },
    ],
    measured_facts: [
      {
        anomaly_ids: [...anomalyIds],
        statement,
      },
    ],
  };
};

interface ViolationMessage {
  message: string;
}

const ungroundedMessages = (
  violations: readonly ViolationMessage[],
): string[] => {
  return violations
    .map((item) => /\d+(?:\.\d+)?/.exec(item.message)?.[0])
    .filter((value): value is string => value !== undefined)
    .toSorted((left, right) => left.localeCompare(right));
};

describe("verifySynthesis", () => {
  test("rejects unknown ANM-999 in measured facts and hypotheses", () => {
    const result = verifySynthesis(
      {
        data_limitations: [],
        hypotheses: [
          {
            hypothesis: "Review ANM-999 before closing the run.",
            related_anomaly_ids: ["ANM-999"],
            suggested_check: "Compare ANM-999 with the detected anomaly list.",
          },
        ],
        measured_facts: [
          {
            anomaly_ids: ["ANM-999"],
            statement: "ANM-999 was recorded in the narrative.",
          },
        ],
      },
      singleAnomalyContext(),
    );

    expect(result.passed).toBeFalsy();
    expect(result.violations).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "UNKNOWN_ANOMALY_ID",
          field: "measured_facts[0].anomaly_ids",
        }),
        expect.objectContaining({
          code: "UNKNOWN_ANOMALY_ID",
          field: "hypotheses[0].related_anomaly_ids",
        }),
      ]),
    );
  });

  test("requires anomaly ids on every measured fact when anomalies exist", () => {
    const result = verifySynthesis(
      groundedContent(
        "Detected 1 anomalies across 10 valid rows out of 10 total rows.",
        [],
      ),
      singleAnomalyContext(),
    );

    expect(result.passed).toBeFalsy();
    expect(result.violations).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "MISSING_ANOMALY_CITATION",
          field: "measured_facts[0].anomaly_ids",
        }),
      ]),
    );
  });

  test("allows empty anomaly ids when the run has zero anomalies", () => {
    const context: SynthesisContext = {
      anomalies: [],
      dataQuality: buildDataQuality({
        malformedCount: 0,
        totalRows: 40,
        validRows: 40,
      }),
      runName: "Zero anomaly fixture",
      thresholds: numberThresholds,
    };
    const result = verifySynthesis(
      {
        data_limitations: [],
        hypotheses: [
          {
            hypothesis: "No configured threshold was crossed in this run.",
            related_anomaly_ids: [],
            suggested_check: "Confirm the monitoring window and thresholds.",
          },
        ],
        measured_facts: [
          {
            anomaly_ids: [],
            statement:
              "Detected 0 anomalies across 40 valid rows out of 40 total rows.",
          },
        ],
      },
      context,
    );

    expect(result.violations).toStrictEqual([]);
    expect(result.passed).toBeTruthy();
  });

  test("accepts formatted amounts, percentages, ids, and timestamps that are grounded", () => {
    const result = verifySynthesis(
      groundedContent(
        "ANM-001 for account ACC-1004 event EVT-2041 at 2099-11-27T16:45:22.000Z showed $15,200.00 (15,200) equal to 5% within 60s.",
        ["ANM-001"],
      ),
      numberContext(),
    );

    expect(result.violations).toStrictEqual([]);
    expect(result.passed).toBeTruthy();
  });

  test("rejects fabricated currency amounts and counts", () => {
    const result = verifySynthesis(
      groundedContent("Fabricated total $99,999 and count 47.", ["ANM-001"]),
      numberContext(),
    );
    const ungrounded = result.violations.filter(
      (item) => item.code === "UNGROUNDED_NUMBER",
    );

    expect(result.passed).toBeFalsy();
    expect(ungroundedMessages(ungrounded)).toStrictEqual(["47", "99999"]);
  });

  test("does not treat numbers inside hypotheses as measured facts", () => {
    const content = groundedContent(
      "Detected 1 anomalies across 10 valid rows out of 10 total rows.",
      ["ANM-001"],
    );

    content.hypotheses = [
      {
        hypothesis: "An operator might look for 47 or $99,999 elsewhere.",
        related_anomaly_ids: ["ANM-001"],
        suggested_check: "Keep 47 inside the suggested check only.",
      },
    ];

    const result = verifySynthesis(content, singleAnomalyContext());

    expect(result.violations).toStrictEqual([]);
    expect(result.passed).toBeTruthy();
  });

  test("ignores digits inside near-miss words such as buggy and attacker", () => {
    const result = verifySynthesis(
      groundedContent(
        "Detected 1 anomalies across 10 valid rows and the feed was not buggy or an attacker.",
        ["ANM-001"],
      ),
      singleAnomalyContext(),
    );

    expect(result.violations).toStrictEqual([]);
    expect(result.passed).toBeTruthy();
  });

  test.each(causalPhrases)(
    "rejects causal phrase %s inside measured facts",
    (phrase) => {
      const result = verifySynthesis(
        groundedContent(`Observed pattern ${phrase} a separate process.`, [
          "ANM-001",
        ]),
        singleAnomalyContext(),
      );

      expect(result.passed).toBeFalsy();
      expect(
        result.violations.every(
          (item) => item.code === "CAUSAL_LANGUAGE_IN_FACT",
        ),
      ).toBeTruthy();
      expect(result.violations.length).toBeGreaterThan(0);
    },
  );

  test("allows causal and speculative phrasing inside hypotheses", () => {
    const content = groundedContent(
      "Detected 1 anomalies across 10 valid rows out of 10 total rows.",
      ["ANM-001"],
    );

    content.hypotheses = [
      {
        hypothesis:
          "This likely suggests the spike was caused by fraud because of a bug or attack and is probably possibly fraudulent, compromised, an outage, indicates risk, implies abuse, and appears to be wrong.",
        related_anomaly_ids: ["ANM-001"],
        suggested_check:
          "Review the account due to the cited rows rather than treating the hypothesis as a fact.",
      },
    ];

    const result = verifySynthesis(content, singleAnomalyContext());

    expect(result.violations).toStrictEqual([]);
    expect(result.passed).toBeTruthy();
  });

  test("requires a data limitation when rows were malformed", () => {
    const context: SynthesisContext = {
      anomalies: [
        buildAnomaly({
          id: "ANM-001",
          measuredValue: 2,
          rule: "REPEATED_FAILURES",
          severity: "medium",
          thresholdValue: 4,
          unit: "failures",
        }),
      ],
      dataQuality: buildDataQuality({
        malformedCount: 4,
        totalRows: 10,
        validRows: 6,
      }),
      runName: "Malformed rows fixture",
      thresholds: numberThresholds,
    };
    const missing = verifySynthesis(
      groundedContent(
        "Detected 1 anomalies across 6 valid rows out of 10 total rows.",
        ["ANM-001"],
      ),
      context,
    );
    const present = verifySynthesis(
      {
        ...groundedContent(
          "Detected 1 anomalies across 6 valid rows out of 10 total rows.",
          ["ANM-001"],
        ),
        data_limitations: ["4 malformed rows were excluded."],
      },
      context,
    );

    expect(missing.passed).toBeFalsy();
    expect(missing.violations).toStrictEqual([
      expect.objectContaining({
        code: "MISSING_DATA_LIMITATION",
        field: "data_limitations",
      }),
    ]);
    expect(present.violations).toStrictEqual([]);
    expect(present.passed).toBeTruthy();
  });

  test("allows a grounded malformed-rows fact with empty anomaly ids", () => {
    const context: SynthesisContext = {
      anomalies: [
        buildAnomaly({
          id: "ANM-001",
          measuredValue: 2,
          rule: "REPEATED_FAILURES",
          severity: "medium",
          thresholdValue: 4,
          unit: "failures",
        }),
      ],
      dataQuality: buildDataQuality({
        malformedCount: 4,
        totalRows: 10,
        validRows: 6,
      }),
      runName: "Malformed rows fact fixture",
      thresholds: numberThresholds,
    };

    const result = verifySynthesis(
      {
        data_limitations: ["4 malformed rows were excluded."],
        hypotheses: [
          {
            hypothesis: "A retry loop may explain the failures.",
            related_anomaly_ids: ["ANM-001"],
            suggested_check: "Review the failed events on account ACC-1004.",
          },
        ],
        measured_facts: [
          {
            anomaly_ids: [],
            statement:
              "4 of 10 rows were malformed and excluded (6 valid rows analyzed).",
          },
          {
            anomaly_ids: ["ANM-001"],
            statement: "REPEATED_FAILURES flagged 1 anomaly.",
          },
        ],
      },
      context,
    );

    expect(result.violations).toStrictEqual([]);
    expect(result.passed).toBeTruthy();
  });

  test("rejects empty measured_facts and empty hypotheses when anomalies exist", () => {
    const result = verifySynthesis(
      {
        data_limitations: [],
        hypotheses: [],
        measured_facts: [],
      },
      singleAnomalyContext(),
    );

    expect(result.passed).toBeFalsy();
    expect(result.violations).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "EMPTY_SYNTHESIS_SECTION",
          field: "measured_facts",
        }),
        expect.objectContaining({
          code: "EMPTY_SYNTHESIS_SECTION",
          field: "hypotheses",
        }),
      ]),
    );
  });

  test("requires anomaly citations on hypotheses when anomalies exist", () => {
    const result = verifySynthesis(
      {
        data_limitations: [],
        hypotheses: [
          {
            hypothesis: "A retry script may explain the duplicate event.",
            related_anomaly_ids: [],
            suggested_check: "Inspect client retry logs.",
          },
        ],
        measured_facts: [
          {
            anomaly_ids: ["ANM-001"],
            statement: "DUPLICATE_TRANSACTION flagged 1 anomaly.",
          },
        ],
      },
      singleAnomalyContext(),
    );

    expect(result.passed).toBeFalsy();
    expect(result.violations).toStrictEqual([
      expect.objectContaining({
        code: "MISSING_ANOMALY_CITATION",
        field: "hypotheses[0].related_anomaly_ids",
      }),
    ]);
  });

  test("requires at least one anomaly-citing fact when anomalies exist alongside malformed rows", () => {
    const context: SynthesisContext = {
      anomalies: [
        buildAnomaly({
          id: "ANM-001",
          measuredValue: 2,
          rule: "REPEATED_FAILURES",
          severity: "medium",
          thresholdValue: 4,
          unit: "failures",
        }),
      ],
      dataQuality: buildDataQuality({
        malformedCount: 4,
        totalRows: 10,
        validRows: 6,
      }),
      runName: "Malformed-only fact fixture",
      thresholds: numberThresholds,
    };

    const result = verifySynthesis(
      {
        data_limitations: ["4 malformed rows were excluded."],
        hypotheses: [
          {
            hypothesis: "A retry loop may explain the failures.",
            related_anomaly_ids: ["ANM-001"],
            suggested_check: "Review failed events on ACC-1004.",
          },
        ],
        measured_facts: [
          {
            anomaly_ids: [],
            statement:
              "4 of 10 rows were malformed and excluded (6 valid rows analyzed).",
          },
        ],
      },
      context,
    );

    expect(result.passed).toBeFalsy();
    expect(result.violations).toStrictEqual([
      expect.objectContaining({
        code: "MISSING_ANOMALY_CITATION",
        field: "measured_facts",
      }),
    ]);
  });

  test("does not let CSV row numbers mask ungrounded counts, while still allowing explicit line references", () => {
    const context = numberContext();
    const disguisedCount = verifySynthesis(
      groundedContent(
        "ANM-002 recorded 21 abnormal transactions totaling $23.",
        ["ANM-002"],
      ),
      context,
    );
    const explicitLines = verifySynthesis(
      groundedContent(
        "ANM-002 on CSV lines 21, 23 measured 640 USD against threshold 70 USD.",
        ["ANM-002"],
      ),
      context,
    );
    const fabricatedLine = verifySynthesis(
      groundedContent(
        "ANM-002 on CSV line 99 measured 640 USD against threshold 70 USD.",
        ["ANM-002"],
      ),
      context,
    );

    expect(disguisedCount.passed).toBeFalsy();
    expect(ungroundedMessages(disguisedCount.violations)).toStrictEqual([
      "21",
      "23",
    ]);
    expect(explicitLines.violations).toStrictEqual([]);
    expect(explicitLines.passed).toBeTruthy();
    expect(fabricatedLine.passed).toBeFalsy();
    expect(ungroundedMessages(fabricatedLine.violations)).toStrictEqual(["99"]);
  });

  test("rejects generic data limitations that fail to acknowledge malformed rows", () => {
    const context: SynthesisContext = {
      anomalies: [
        buildAnomaly({
          id: "ANM-001",
          measuredValue: 2,
          rule: "REPEATED_FAILURES",
          severity: "medium",
          thresholdValue: 4,
          unit: "failures",
        }),
      ],
      dataQuality: buildDataQuality({
        malformedCount: 4,
        totalRows: 10,
        validRows: 6,
      }),
      runName: "Generic limitation fixture",
      thresholds: numberThresholds,
    };

    const result = verifySynthesis(
      {
        ...groundedContent("REPEATED_FAILURES flagged 1 anomaly.", ["ANM-001"]),
        data_limitations: ["Timestamps are reported in UTC."],
      },
      context,
    );

    expect(result.passed).toBeFalsy();
    expect(result.violations).toStrictEqual([
      expect.objectContaining({
        code: "MISSING_DATA_LIMITATION",
        field: "data_limitations",
      }),
    ]);
  });
});
