/**
 * The camera loop shared by Práctica, the camera check and the battle: video, detection, the meters
 * and the D (debug) and R (record) keys. What each frame means is up to the caller.
 */
import { KEY_DEBUG, KEY_RECORD, POSE_MODEL } from '../config';
import type { CycleEvent, CycleStep } from '../core/cycleCounter';
import type { EligibilityState } from '../core/eligibility';
import { primaryPerson } from '../core/primaryPerson';
import type { Frame, Person } from '../core/types';
import { downloadRecording } from '../recording/download';
import { Recorder } from '../recording/recorder';
import { drawDebugPanel } from '../render/debugPanel';
import type { Renderer } from '../render/renderer';
import type { Devices } from './cameraService';

export interface FrameInfo {
  eligibility: EligibilityState;
  step: CycleStep | null;
  autoResetInMs: number | null;
  lastEvent: { event: CycleEvent; t: number } | null;
}

export interface LoopHandlers {
  /** Draws over the video and says what the debug panel shows. */
  onFrame(t: number, player: Person | null): FrameInfo;
  /** The camera or the detector died; the loop has already stopped. */
  onFail(lines: readonly string[]): void;
}

/** Returns what stops the loop. The camera and detector stay open: the caller decides. */
export function startGameLoop(
  renderer: Renderer,
  { camera, detector }: Devices,
  handlers: LoopHandlers,
): () => void {
  const { video } = camera;
  const recorder = new Recorder();
  const listeners = new AbortController();
  let debugVisible = false;
  let endFrames = (): void => {};

  const saveRecording = (): void => {
    const recording = recorder.stop();
    if (recording) downloadRecording(recording, new Date());
  };

  const stop = (): void => {
    listeners.abort();
    endFrames();
    // Do not lose what was recorded.
    saveRecording();
  };

  const fail = (lines: readonly string[]): void => {
    stop();
    handlers.onFail(lines);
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
      }
    },
    { signal: listeners.signal },
  );

  camera.onLost(
    () => fail(['Se perdió la cámara.', 'Vuelve a conectarla y recarga la página.']),
    listeners.signal,
  );

  endFrames = camera.start((t) => {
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
    if (debugVisible) {
      // Any other pose (a merged duplicate): faint, only for debugging.
      for (const person of frame.persons) {
        if (person !== player) renderer.drawSkeleton(person, 'ignored');
      }
    }
    const info = handlers.onFrame(t, player);

    const fps = camera.fps;
    const inference = detector.stats;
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
        eligibility: info.eligibility,
        step: info.step,
        autoResetInMs: info.autoResetInMs,
        lastEvent: info.lastEvent && {
          event: info.lastEvent.event,
          secondsAgo: (t - info.lastEvent.t) / 1000,
        },
      });
    }
  });

  return stop;
}
