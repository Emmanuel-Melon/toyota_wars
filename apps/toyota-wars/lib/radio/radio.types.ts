export type RadioChannel = "command" | "ally";

export type RadioPriority = "routine" | "urgent";

export interface RadioMessage {
  id: string;
  channel: RadioChannel;
  callsign: string;
  title: string;
  body: string;
  priority: RadioPriority;
  receivedAt: number;
  ttlMs: number;
  /** Optional voice-over path, e.g. "/audio/dialog/barks/<id>.mp3". */
  audio?: string;
}

export type RadioTransmission = Omit<RadioMessage, "receivedAt" | "ttlMs"> & {
  ttlMs?: number;
};
