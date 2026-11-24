import { describe, expect, it } from "vitest";
import { composeSpeechTranscript } from "@/lib/speechTranscript";

describe("speech transcript composition", () => {
  it("keeps finalized words when the recognizer revises interim words", () => {
    const first = composeSpeechTranscript("", [
      { transcript: "I paid ", isFinal: true },
      { transcript: "15 rupee", isFinal: false },
    ]);
    const revised = composeSpeechTranscript("", [
      { transcript: "I paid ", isFinal: true },
      { transcript: "15 rupees for snacks", isFinal: false },
    ]);

    expect(first.text).toBe("I paid 15 rupee");
    expect(revised.text).toBe("I paid 15 rupees for snacks");
  });

  it("preserves typed text and appends finalized speech in order", () => {
    const result = composeSpeechTranscript("Add to budget: ", [
      { transcript: "I paid ", isFinal: true },
      { transcript: "yesterday", isFinal: true },
    ]);

    expect(result.text).toBe("Add to budget: I paid yesterday");
    expect(result.provisional).toBe("");
  });
});