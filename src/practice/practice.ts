/** The single-player counter ("Práctica"). Needs no account and no network. */
import { Camera } from '../camera/camera';
import { KEY_DEBUG, KEY_RECORD, KEY_RESET, POSE_MODEL } from '../config';
import type { CycleEvent } from '../core/cycleCounter';
import { autoResetInMs, INITIAL_SESSION, resetCount, stepSession } from '../core/session';
import { primaryPerson } from '../core/primaryPerson';
import type { Frame } from '../core/types';
import { PoseDetector } from '../detection/poseDetector';
import { downloadRecording } from '../recording/download';
import { Recorder } from '../recording/recorder';
import { drawDebugPanel } from '../render/debugPanel';
import { guideMessage } from '../render/guide';
import { Renderer } from '../render/renderer';

/** Starts camera, detector and counter on the canvas. Returns the function that releases them. */
export function startPractice(canvas: HTMLCanvasElement): () => void {
  const renderer = new Renderer(canvas);
  let disposed = false;
  let dispose: (() => void) | null = null;

  const start = async (): Promise<void> => {
    renderer.drawFullMessage(['Iniciando cámara y detector…']);

    let camera: Camera;
    try {
      camera = await Camera.open();
    } catch (error) {
      console.error(error);
      renderer.drawFullMessage(cameraErrorMessage(error));
      return;
    }
    // The player may have left the screen while the permission prompt was open.
    if (disposed) {
      camera.stop();
      return;
    }

    let detector: PoseDetector;
    try {
      detector = await PoseDetector.create();
    } catch (error) {
      console.error(error);
      camera.stop();
      renderer.drawFullMessage([
        'No se pudo cargar el detector de poses.',
        'Revisa la consola y recarga la página.',
      ]);
      return;
    }
    if (disposed) {
      camera.stop();
      detector.close();
      return;
    }

    dispose = run(renderer, camera, detector);
  };

  void start();

  return () => {
    disposed = true;
    dispose?.();
    dispose = null;
  };
}

function run(renderer: Renderer, camera: Camera, detector: PoseDetector): () => void {
  const { video } = camera;
  const recorder = new Recorder();
  const listeners = new AbortController();
  let debugVisible = false;
  // A single player (D18): counter plus the reset rules.
  let session = INITIAL_SESSION;
  let lastEvent: { event: CycleEvent; t: number } | null = null;

  const saveRecording = (): void => {
    const recording = recorder.stop();
    if (recording) downloadRecording(recording, new Date());
  };

  const fail = (lines: readonly string[]): void => {
    camera.stop();
    // Do not lose what was recorded up to the failure.
    saveRecording();
    renderer.drawFullMessage(lines);
  };

  window.addEventListener(
    'keydown',
    (event) => {
      // Leave browser shortcuts such as Ctrl+R and Ctrl+D alone.
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === KEY_DEBUG) {
        debugVisible = !debugVisible;
      } else if (key === KEY_RECORD) {
        if (recorder.isRecording) saveRecording();
        else recorder.start(video.videoWidth, video.videoHeight);
      } else if (key === KEY_RESET) {
        event.preventDefault();
        session = resetCount(session);
        lastEvent = null;
      }
    },
    { signal: listeners.signal },
  );

  camera.onLost(() => fail(['Se perdió la cámara.', 'Vuelve a conectarla y recarga la página.']));

  camera.start((t) => {
    // Video is drawn right before detecting so the skeleton matches the displayed frame.
    renderer.drawVideo(video);
    let frame: Frame;
    try {
      frame = { t, persons: detector.detect(video, t) };
    } catch (error) {
      console.error(error);
      fail(['El detector de poses falló.', 'Recarga la página.']);
      return;
    }
    recorder.add(frame);

    const player = primaryPerson(frame.persons);
    const step = stepSession(session, player, t);
    session = step.state;
    const { cycleStep } = step;
    if (cycleStep?.event) lastEvent = { event: cycleStep.event, t };
    if (step.autoReset) lastEvent = null;
    const { eligibility, cycle } = session.player;

    const fps = camera.fps;
    const inference = detector.stats;
    if (debugVisible) {
      // Any other pose (a merged duplicate): faint, only for debugging.
      for (const person of frame.persons) {
        if (person !== player) renderer.drawSkeleton(person, 'ignored');
      }
    }
    if (player) {
      renderer.drawSkeleton(player, eligibility.eligible ? 'player' : 'ineligible');
      renderer.drawCount(cycle.count, player);
    }
    const guide = guideMessage(player !== null, eligibility);
    if (guide) renderer.drawGuide(guide);
    renderer.drawHud({
      cameraFps: fps.camera,
      inferenceFps: inference?.fps ?? null,
      inferenceMs: inference?.averageMs ?? null,
      recording: recorder.isRecording
        ? { durationMs: recorder.durationMs, frameCount: recorder.frameCount }
        : null,
    });
    if (debugVisible) {
      drawDebugPanel(renderer, {
        model: POSE_MODEL,
        width: video.videoWidth,
        height: video.videoHeight,
        nominalFps: camera.nominalFps,
        processedFps: fps.processed,
        inferenceMaxMs: inference?.maxMs ?? null,
        persons: frame.persons,
        eligibility,
        step: cycleStep,
        autoResetInMs: autoResetInMs(session, t),
        lastEvent: lastEvent && {
          event: lastEvent.event,
          secondsAgo: (t - lastEvent.t) / 1000,
        },
      });
    }
  });

  return () => {
    listeners.abort();
    camera.stop();
    saveRecording();
    detector.close();
  };
}

function cameraErrorMessage(error: unknown): string[] {
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
      return ['No hay permiso para usar la cámara.', 'Permítela en el navegador y recarga la página.'];
    case 'NotFoundError':
      return ['No se encontró ninguna cámara.', 'Conéctala y recarga la página.'];
    case 'NotReadableError':
      return ['La cámara está ocupada por otra aplicación.', 'Ciérrala y recarga la página.'];
    default:
      return ['No se pudo iniciar la cámara.', 'Revisa la consola y recarga la página.'];
  }
}
