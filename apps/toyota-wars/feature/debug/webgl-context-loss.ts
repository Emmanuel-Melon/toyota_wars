const EXPECTED_LOSS_TTL_MS = 1500;

type PendingLoss = {
  reason: string;
  expiresAt: number;
};

const expectedLosses = new WeakMap<HTMLCanvasElement, PendingLoss>();
const unexpectedLosses = new WeakSet<HTMLCanvasElement>();

export function expectContextLoss(
  canvas: HTMLCanvasElement | null,
  reason: string,
) {
  if (!canvas) return;
  expectedLosses.set(canvas, {
    reason,
    expiresAt: performance.now() + EXPECTED_LOSS_TTL_MS,
  });
}

export function consumeContextLoss(canvas: HTMLCanvasElement): string | null {
  const pending = expectedLosses.get(canvas);
  expectedLosses.delete(canvas);
  if (!pending) return null;
  return performance.now() <= pending.expiresAt ? pending.reason : null;
}

export function markUnexpectedContextLoss(canvas: HTMLCanvasElement) {
  unexpectedLosses.add(canvas);
}

export function wasUnexpectedContextLoss(canvas: HTMLCanvasElement): boolean {
  return unexpectedLosses.has(canvas);
}

export function clearUnexpectedContextLoss(canvas: HTMLCanvasElement) {
  unexpectedLosses.delete(canvas);
}
