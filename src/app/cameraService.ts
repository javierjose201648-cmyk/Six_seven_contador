/** Opens the camera and the detector once and keeps them for the screens that follow (Plan 06). */
import { Camera } from '../camera/camera';
import { PoseDetector } from '../detection/poseDetector';

export interface Devices {
  camera: Camera;
  detector: PoseDetector;
}

/** Why they could not be opened, as the lines to show. */
export class DeviceError extends Error {
  constructor(readonly lines: readonly string[]) {
    super(lines[0]);
  }
}

let current: Promise<Devices> | null = null;

export async function acquireDevices(): Promise<Devices> {
  const devices = await (current ??= openAndRemember());
  if (!devices.camera.lost) return devices;
  // Unplugged while nobody was watching: open again.
  releaseDevices();
  return (current ??= openAndRemember());
}

export function releaseDevices(): void {
  const old = current;
  current = null;
  void old?.then(
    ({ camera, detector }) => {
      camera.stop();
      detector.close();
    },
    () => {},
  );
}

function openAndRemember(): Promise<Devices> {
  const opening: Promise<Devices> = open().catch((error: unknown) => {
    // So that the next screen tries again.
    if (current === opening) current = null;
    throw error;
  });
  return opening;
}

async function open(): Promise<Devices> {
  let camera: Camera;
  try {
    camera = await Camera.open();
  } catch (error) {
    console.error(error);
    throw new DeviceError(cameraErrorMessage(error));
  }
  try {
    return { camera, detector: await PoseDetector.create() };
  } catch (error) {
    console.error(error);
    camera.stop();
    throw new DeviceError([
      'No se pudo cargar el detector de poses.',
      'Revisa la consola y recarga la página.',
    ]);
  }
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
