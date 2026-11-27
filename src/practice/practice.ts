/** The single-player counter ("Práctica"). Needs no account and no network. */
import { acquireDevices, DeviceError, releaseDevices } from '../app/cameraService';
import type { Devices } from '../app/cameraService';
import { startGameLoop } from '../app/gameLoop';
import { KEY_RESET } from '../config';
import type { CycleEvent } from '../core/cycleCounter';
import { autoResetInMs, INITIAL_SESSION, resetCount, stepSession } from '../core/session';
import { guideMessage } from '../render/guide';
import { Renderer } from '../render/renderer';

/** Starts camera, detector and counter on the canvas. Returns the function that releases them. */
export function startPractice(canvas: HTMLCanvasElement): () => void {
  const renderer = new Renderer(canvas);
  let disposed = false;
  let dispose: (() => void) | null = null;

  const start = async (): Promise<void> => {
    renderer.drawFullMessage(['Iniciando cámara y detector…']);
    let devices: Devices;
    try {
      devices = await acquireDevices();
    } catch (error) {
      console.error(error);
      if (!disposed && error instanceof DeviceError) renderer.drawFullMessage(error.lines);
      return;
    }
    // The player may have left the screen while the permission prompt was open.
    if (!disposed) dispose = run(renderer, devices);
  };

  void start();

  return () => {
    disposed = true;
    dispose?.();
    dispose = null;
    releaseDevices();
  };
}

function run(renderer: Renderer, devices: Devices): () => void {
  const listeners = new AbortController();
  // A single player (D18): counter plus the reset rules.
  let session = INITIAL_SESSION;
  let lastEvent: { event: CycleEvent; t: number } | null = null;

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() === KEY_RESET) {
        event.preventDefault();
        session = resetCount(session);
        lastEvent = null;
      }
    },
    { signal: listeners.signal },
  );

  const stop = startGameLoop(renderer, devices, {
    onFrame(t, player) {
      const step = stepSession(session, player, t);
      session = step.state;
      const { cycleStep } = step;
      if (cycleStep?.event) lastEvent = { event: cycleStep.event, t };
      if (step.autoReset) lastEvent = null;
      const { eligibility, cycle } = session.player;

      if (player) {
        renderer.drawSkeleton(player, eligibility.eligible ? 'player' : 'ineligible');
        renderer.drawCount(cycle.count, player);
      }
      const guide = guideMessage(player !== null, eligibility);
      if (guide) renderer.drawGuide(guide);
      return { eligibility, step: cycleStep, autoResetInMs: autoResetInMs(session, t), lastEvent };
    },
    onFail(lines) {
      releaseDevices();
      renderer.drawFullMessage(lines);
    },
  });

  return () => {
    listeners.abort();
    stop();
  };
}
