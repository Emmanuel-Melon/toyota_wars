import { resumeAudioContext } from "./audio.context";

const NAV_SRC = "/audio/menu-navigation.mp3";
const CONFIRM_SRC = "/audio/menu-confirm.mp3";

let navAudio: HTMLAudioElement | null = null;
let confirmAudio: HTMLAudioElement | null = null;

function getAudio(src: string, volume: number): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  const audio = new Audio(src);
  audio.preload = "auto";
  audio.volume = volume;
  audio.load();
  return audio;
}

export function preloadMenuSfx(): void {
  if (typeof window === "undefined") return;
  if (!navAudio) navAudio = getAudio(NAV_SRC, 0.45);
  if (!confirmAudio) confirmAudio = getAudio(CONFIRM_SRC, 0.55);
}

function play(
  audio: HTMLAudioElement | null,
  src: string,
  volume: number,
): void {
  if (typeof window === "undefined") return;
  const base = audio ?? getAudio(src, volume);
  if (!base) return;
  const node = base.cloneNode(true) as HTMLAudioElement;
  node.volume = volume;
  void node.play().catch(() => {});
}

export function playMenuNavigate(): void {
  resumeAudioContext();
  preloadMenuSfx();
  play(navAudio, NAV_SRC, 0.45);
}

export function playMenuConfirm(): void {
  resumeAudioContext();
  preloadMenuSfx();
  play(confirmAudio, CONFIRM_SRC, 0.55);
}
