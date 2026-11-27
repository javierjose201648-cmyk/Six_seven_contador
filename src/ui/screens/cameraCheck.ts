/** Camera, detector and framing before a battle (Plan 07 §7). Leaves both open for it. */
import { acquireDevices, DeviceError, releaseDevices } from '../../app/cameraService';
import { startGameLoop } from '../../app/gameLoop';
import { LOW_FPS_WARNING } from '../../config';
import { INITIAL_SESSION, stepSession } from '../../core/session';
import { guideMessage } from '../../render/guide';
import { formatFps, Renderer } from '../../render/renderer';
import { button, el, link } from '../dom';
import { PATHS } from '../routes';
import type { Route } from '../routes';
import { STRINGS } from '../strings';
import type { Screen, ScreenContext } from './types';

type CameraRoute = Extract<Route, { name: 'camera' }>;

export function cameraCheckScreen(route: CameraRoute): Screen {
  return (root, context) => mountCameraCheck(root, context, route);
}

function mountCameraCheck(
  root: HTMLElement,
  { store, social, navigate }: ScreenContext,
  route: CameraRoute,
): () => void {
  const canvas = el('canvas', { id: 'stage', width: '1280', height: '720' });
  const renderer = new Renderer(canvas);
  const items = [STRINGS.checkCamera, STRINGS.checkDetector, STRINGS.checkBody].map((text) =>
    el('li', {}, [text]),
  );
  const note = el('p', { class: 'note' }, [STRINGS.loadingDetector]);
  const next = button(
    STRINGS.continue,
    () => {
      store.set({ cameraChecked: true });
      // Replace on the way on: going back from there must not return to the check.
      if (route.next === 'queue') location.replace(PATHS.queue);
      else if (!('target' in route)) navigate(PATHS.home);
      else {
        // An accepted invitation takes the router to the battle; the rest waits at home.
        const { next: kind, target } = route;
        location.replace(PATHS.home);
        social.report(kind === 'challenge' ? social.challenge(target) : social.accept(target));
      }
    },
    'button primary',
  );
  next.disabled = true;
  root.append(
    canvas,
    el('aside', { class: 'checklist' }, [
      el('ul', {}, items),
      note,
      next,
      link(STRINGS.back, PATHS.home),
    ]),
  );

  let left = false;
  let stop = (): void => {};
  const mark = (index: number): void => items[index]?.classList.add('done');

  renderer.drawFullMessage([STRINGS.loadingDetector]);
  void acquireDevices().then(
    (devices) => {
      if (left) return;
      mark(0);
      mark(1);
      let session = INITIAL_SESSION;
      stop = startGameLoop(renderer, devices, {
        onFrame(t, player) {
          const step = stepSession(session, player, t, { autoReset: false });
          session = step.state;
          const { eligibility } = session.player;
          if (player) {
            renderer.drawSkeleton(player, eligibility.eligible ? 'player' : 'ineligible');
          }
          const guide = guideMessage(player !== null, eligibility);
          if (guide) renderer.drawGuide(guide);
          // Once is enough: the player walks back to the laptop to press the button.
          if (eligibility.eligible) {
            mark(2);
            next.disabled = false;
          }
          const fps = devices.camera.fps.camera;
          const slow = fps !== null && fps < LOW_FPS_WARNING;
          const status = slow ? STRINGS.lowLight : `${STRINGS.cameraFps}: ${formatFps(fps)}`;
          if (note.textContent !== status) note.textContent = status;
          return { eligibility, step: step.cycleStep, autoResetInMs: null, lastEvent: null };
        },
        onFail(lines) {
          releaseDevices();
          next.disabled = true;
          renderer.drawFullMessage(lines);
        },
      });
    },
    (error: unknown) => {
      console.error(error);
      if (left || !(error instanceof DeviceError)) return;
      note.textContent = '';
      renderer.drawFullMessage(error.lines);
    },
  );

  return () => {
    left = true;
    stop();
  };
}
