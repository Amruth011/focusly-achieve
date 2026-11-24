export interface SpeechTranscriptSegment {
  transcript: string;
  isFinal: boolean;
}

export interface SpeechTranscript {
  confirmed: string;
  provisional: string;
  text: string;
}

/** Keeps finalized speech stable while allowing the recognizer to revise interim words. */
export function composeSpeechTranscript(
  base: string,
  segments: readonly SpeechTranscriptSegment[],
): SpeechTranscript {
  const confirmed = segments.filter((segment) => segment.isFinal).map((segment) => segment.transcript).join("");
  const provisional = segments.filter((segment) => !segment.isFinal).map((segment) => segment.transcript).join("");

  return { confirmed, provisional, text: `${base}${confirmed}${provisional}` };
}