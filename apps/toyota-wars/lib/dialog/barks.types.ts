// apps/toyota-wars/lib/dialog/barks.types.ts
import type { RadioChannel } from "@/lib/radio/radio.types";

export type BarkKind = "radio" | "system";

export type RadioBarkEntry = {
  readonly id: string;
  readonly speakerId: string;
  readonly text: string;
  readonly durationMs: number;
};

export type BarkSpeaker = {
  readonly name: string;
  readonly callsign: string;
  // JSON imports widen literals to string; narrowed to RadioChannel on resolve.
  readonly channel: string;
};

export type RadioBarkSchema = {
  readonly audioDir: string;
  readonly speakers: Record<string, BarkSpeaker>;
  readonly triggers: Record<string, readonly RadioBarkEntry[]>;
};

export type SystemBarkCategory = "prompt" | "feedback";

export type SystemBarkEntry = {
  readonly id: string;
  // JSON imports widen string literals to `string`; narrowed on resolve.
  readonly category: string;
  readonly text: string;
  readonly durationMs: number;
  readonly silent?: boolean;
};

export type SystemBarkSchema = {
  readonly audioDir?: string;
  readonly triggers: Record<string, readonly SystemBarkEntry[]>;
};

export type ResolvedRadioBark = {
  kind: "radio";
  id: string;
  trigger: string;
  speakerId: string;
  speaker: string;
  callsign: string;
  channel: RadioChannel;
  text: string;
  durationMs: number;
  audio: string;
};

export type ResolvedSystemBark = {
  kind: "system";
  id: string;
  trigger: string;
  category: SystemBarkCategory;
  text: string;
  durationMs: number;
  audio: string | null;
};

export type ResolvedBark = ResolvedRadioBark | ResolvedSystemBark;

export type RadioBarkPickOptions = {
  cooldownMs?: number;
  chance?: number;
  availableSpeakerIds?: readonly string[];
  isRadioBusy?: boolean;
};

export type SystemBarkPickOptions = {
  cooldownMs?: number;
  chance?: number;
  /** Default false: system HUD prompts usually display even while radio chatter is active. */
  respectRadioBusy?: boolean;
  isRadioBusy?: boolean;
};
