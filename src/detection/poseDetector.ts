import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { DurationMeter } from '../camera/meters';
import type { DurationStats } from '../camera/meters';
import {
  METER_WINDOW_MS,
  MIN_POSE_DETECTION_CONFIDENCE,
  MIN_POSE_PRESENCE_CONFIDENCE,
  MIN_TRACKING_CONFIDENCE,
  NUM_POSES,
  POSE_MODEL,
} from '../config';
import type { Person } from '../core/types';
import { toPersons } from './toPersons';

const ASSETS = `${import.meta.env.BASE_URL}mediapipe`;

export class PoseDetector {
  private readonly meter = new DurationMeter(METER_WINDOW_MS);

  private constructor(private readonly landmarker: PoseLandmarker) {}

  static async create(): Promise<PoseDetector> {
    const fileset = await FilesetResolver.forVisionTasks(`${ASSETS}/wasm`);
    const landmarker = await PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: `${ASSETS}/pose_landmarker_${POSE_MODEL}.task`,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numPoses: NUM_POSES,
      minPoseDetectionConfidence: MIN_POSE_DETECTION_CONFIDENCE,
      minPosePresenceConfidence: MIN_POSE_PRESENCE_CONFIDENCE,
      minTrackingConfidence: MIN_TRACKING_CONFIDENCE,
      outputSegmentationMasks: false,
    });
    return new PoseDetector(landmarker);
  }

  /** Frees the model. The detector cannot be used afterwards. */
  close(): void {
    this.landmarker.close();
  }

  get stats(): DurationStats | null {
    return this.meter.stats();
  }

  /** `t` must be strictly greater than in the previous call. */
  detect(video: HTMLVideoElement, t: number): Person[] {
    const start = performance.now();
    const result = this.landmarker.detectForVideo(video, t);
    this.meter.add(t, performance.now() - start);
    return toPersons(result.landmarks, video.videoWidth, video.videoHeight);
  }
}
