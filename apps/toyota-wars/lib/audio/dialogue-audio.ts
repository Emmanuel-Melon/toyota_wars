let current: HTMLAudioElement | null = null;

export function playDialogueLine(src: string, volume = 0.9): void {
  stopDialogueLine();
  if (typeof window === "undefined") return;

  const audio = new Audio(src);
  audio.preload = "auto";
  audio.volume = volume;
  current = audio;
  void audio.play().catch(() => {
    if (current === audio) current = null;
  });
}

export function stopDialogueLine(): void {
  if (!current) return;
  current.pause();
  current.currentTime = 0;
  current = null;
}
