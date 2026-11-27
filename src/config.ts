// Every threshold, timing and tunable of the app lives here.

// --- Camera ---
export const CAMERA_WIDTH = 1280;
export const CAMERA_HEIGHT = 720;
/** Asks for 60 so a faster camera is used automatically; the reference webcam gives 30. */
export const CAMERA_IDEAL_FPS = 60;
/** Below this many real camera fps the low-light / slow-camera warning is shown. */
export const LOW_FPS_WARNING = 25;
/** A frame's captureTime is trusted only if it is within this distance of its arrival. */
export const MAX_CAPTURE_OFFSET_MS = 1000;

// --- Detection ---
/** Switch to 'lite' if inference drops below 30 fps. */
export const POSE_MODEL: 'full' | 'lite' = 'full';
/** A single player (D18). */
export const NUM_POSES = 1;
export const MIN_POSE_DETECTION_CONFIDENCE = 0.5;
export const MIN_POSE_PRESENCE_CONFIDENCE = 0.5;
export const MIN_TRACKING_CONFIDENCE = 0.5;

// --- Person and eligibility (SPEC §2–3) ---
/** Two poses closer than this many shoulder widths are the same person (D14). */
export const DUPLICATE_MAX_DISTANCE = 0.5;
/** Every required keypoint needs at least this visibility. */
export const MIN_VISIBILITY = 0.6;
/** Consecutive frames meeting / failing the requirements to become / stop being eligible. */
export const ELIGIBILITY_ENTER_FRAMES = 5;
export const ELIGIBILITY_EXIT_FRAMES = 10;

// --- Six seven counting (SPEC §4) ---
/** Dead-zone half width for the signal d, in shoulder widths. */
export const HALF_THRESHOLD = 0.25;
/** Elbow angle range (shoulder–elbow–wrist) of the raised arm. The lowered arm may be straight. */
export const ELBOW_ANGLE_MIN = 30;
export const ELBOW_ANGLE_MAX = 160;
/** Highest a wrist may go above the shoulders, in shoulder widths. */
export const WRIST_ABOVE_SHOULDER_MAX = 0.75;
/** Shortest and longest accepted time between two valid phase switches. */
export const HALF_CYCLE_MIN_MS = 50;
export const HALF_CYCLE_MAX_MS = 1000;

// --- Counter reset (SPEC §5) ---
/** With nobody in front of the camera for this long, the counter goes back to 0 (D19). */
export const ABSENT_RESET_MS = 5000;

// --- Online (Plan 03) ---
/** Requests to /api/time per clock sync; the first one is dropped (cold start). */
export const CLOCK_SYNC_SAMPLES = 6;
/** An API request without an answer after this long counts as offline. */
export const API_TIMEOUT_MS = 8000;
/** Extra tries for requests that only read, so repeating them changes nothing. */
export const API_READ_RETRIES = 1;

// --- Battle (Plans 04 and 06) ---
// The rules both sides need live in shared/gameRules.ts.
export * from '../shared/gameRules';
/** How long "¡YA!" stays on screen. */
export const GO_MS = 500;
/** The final count waits this long, for frames captured just before the end. */
export const FINAL_SEND_DELAY_MS = 200;
/** How often the battle checks deadlines and reports. */
export const BATTLE_TICK_MS = 100;
/** How often the match is asked again while nothing is being reported (notices may get lost). */
export const MATCH_POLL_MS = 2000;
export const COLLECTING_POLL_MS = 1000;
/** The timer turns red for the last stretch. */
export const TIMER_WARNING_MS = 10_000;

// --- Random battle queue (Plan 05) ---
/** After waiting this long, the screen says there are few players. */
export const QUEUE_LONG_WAIT_MS = 120_000;
/** How often the waiting time on screen is redrawn. */
export const QUEUE_CLOCK_MS = 500;

// --- Friends and invitations (Plans 02 and 05) ---
/** Typing stops this long before searching. */
export const SEARCH_DEBOUNCE_MS = 300;
/** How often invitation deadlines are checked and their bars redrawn. */
export const INVITE_TICK_MS = 250;
/** While my invitation waits, the server is asked this often (its notice may get lost). */
export const INVITE_POLL_MS = 3000;
/** How long a short message stays on screen. */
export const TOAST_MS = 5000;

// --- Measurement ---
/** Sliding window used by the fps meters. */
export const METER_WINDOW_MS = 1000;

// --- Rendering ---
/** Skeleton points and bones below this visibility are drawn faint. */
export const SKELETON_SOLID_VISIBILITY = 0.6;

// --- Keyboard ---
export const KEY_DEBUG = 'd';
export const KEY_RECORD = 'r';
/** Space bar: puts the counter back to 0. */
export const KEY_RESET = ' ';
