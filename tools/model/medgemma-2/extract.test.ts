import { expect, spyOn, test } from "bun:test";
import { validateEvents } from "./events";
import { extractClinicalEvents } from "./extract";
import * as inference from "./inference";

const wording = "Hemoglobin: ١١٫٢ g/dL";
const citationIds = ["hemoglobin", "glucose"];
const segments = [
  { id: "hemoglobin", text: wording },
  { id: "glucose", text: "Glucose: 90 mg/dL" },
];
const event = {
  type: "lab", label: "Hemoglobin", encounterDate: null, reportDate: null, visitLabel: null, citationIds,
};

test.each([
  { value: 90, unit: "mg/dL", supported: false },
  { value: 11.2, unit: "g/dL", supported: true },
])("keeps the hemoglobin quote when the proposed value is $value $unit", async ({ value, unit, supported }) => {
  const completion = spyOn(inference, "complete").mockResolvedValue(JSON.stringify({
    events: [{ ...event, quoteId: "hemoglobin", value, unit }],
  }));
  try {
    const extracted = await extractClinicalEvents(segments, "/unused.gguf");
    const validated = validateEvents({ events: [{ ...event, wording, value, unit }] }, { segments });

    expect(validated.rejected).toBe(0);
    for (const { events } of [extracted, validated]) {
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ ...event, wording });
      if (supported) {
        expect(events[0]).toMatchObject({ value, unit });
      } else {
        expect(events[0]).not.toHaveProperty("value");
        expect(events[0]).not.toHaveProperty("unit");
      }
    }
  } finally {
    completion.mockRestore();
  }
});
