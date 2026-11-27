/**
 * One battle on screen (Plan 06): notices + camera loop + core counting + API + drawing. The API's
 * answers are the truth; notices and the live channel only make things show sooner.
 */
import { isOver } from '../../shared/matchMachine';
import type { MatchDto, UserNotice } from '../../shared/protocol';
import { BATTLE_TICK_MS, COLLECTING_POLL_MS, KEY_RESET, MATCH_POLL_MS } from '../config';
import { matchPhase, newMatchCounter, stepMatchFrame } from '../core/match';
import type { MatchWindow } from '../core/match';
import { newReporter, stepReporter } from '../core/scoreReporter';
import { api, ClientError } from '../net/api';
import { serverNow, syncClock, toFrameTime } from '../net/clock';
import { joinMatchChannel } from '../net/matchChannel';
import type { MatchChannel } from '../net/matchChannel';
import { getSupabase } from '../net/supabase';
import { drawBattleHud } from '../render/battleHud';
import { guideMessage } from '../render/guide';
import { Renderer } from '../render/renderer';
import { abandonedMessage } from '../ui/battleText';
import { STRINGS } from '../ui/strings';
import { acquireDevices, DeviceError, releaseDevices } from './cameraService';
import { startGameLoop } from './gameLoop';
import { mergeMatch } from './matchView';
import type { Notices } from './notices';
import type { Store } from './store';

export interface BattleOptions {
  matchId: string;
  store: Store;
  notices: Notices;
  /** The camera part is over for me, but the match is not: show this meanwhile. */
  onWaiting(message: string): void;
  onOver(match: MatchDto): void;
  /** There is no such match for me. */
  onGone(): void;
}

export interface Battle {
  /** What leaving now would mean. */
  situation(): { playing: boolean; count: number };
  leave(): void;
  release(): void;
}

export function startBattle(canvas: HTMLCanvasElement, options: BattleOptions): Battle {
  const { matchId, store, notices } = options;
  const userId = store.get().user!.id;
  const renderer = new Renderer(canvas);
  const listeners = new AbortController();

  let match: MatchDto | null = null;
  let counter = newMatchCounter();
  let reporter = newReporter();
  let eligibleOnce = false;
  let readyAt: number | null = null;
  let pollAt: number | null = null;
  let stopLoop: (() => void) | null = null;
  let loopStarted = false;
  /** Nothing else happens: released, finished or replaced by another tab. */
  let done = false;
  let waiting = false;
  let pressedLeave = false;

  let channel: MatchChannel | null = null;
  let channelQueue: Promise<void> = Promise.resolve();
  let wantsChannel = false;
  let liveScore = 0;
  let opponentSeen = false;
  let opponentPresent = false;

  const window_ = (): MatchWindow | null =>
    match && match.startsAt !== null && match.endsAt !== null
      ? { startsAt: toFrameTime(match.startsAt), endsAt: toFrameTime(match.endsAt) }
      : null;

  const closeCamera = (): void => {
    stopLoop?.();
    stopLoop = null;
  };

  /** Joins or leaves `match:<id>` to follow the connection; one operation at a time. */
  const syncChannel = (): void => {
    const wanted = !done && !waiting && match !== null && store.get().realtime === 'connected';
    if (wanted === wantsChannel) return;
    wantsChannel = wanted;
    channelQueue = channelQueue
      .then(async () => {
        const old = channel;
        channel = null;
        opponentPresent = false;
        opponentSeen = false;
        await old?.close();
        const client = getSupabase();
        if (!wantsChannel || !client || !match) return;
        const opponentId = match.opponent.id;
        channel = joinMatchChannel(client, matchId, userId, {
          onScore(from, count) {
            if (from === opponentId) liveScore = Math.max(liveScore, count);
          },
          onPresence(userIds) {
            opponentPresent = opponentId !== null && userIds.has(opponentId);
            opponentSeen ||= opponentPresent;
          },
        });
      })
      .catch((error: unknown) => console.warn(error));
  };

  const finish = (): void => {
    done = true;
    clearInterval(timer);
    closeCamera();
    syncChannel();
  };

  const apply = (next: MatchDto): void => {
    if (done) return;
    if (!match && next.startsAt !== null && serverNow() >= next.startsAt) {
      // Joining a match in progress (reload): go on from what the server has.
      counter = newMatchCounter(next.you.score);
      reporter = newReporter(next.you.seq);
    }
    match = mergeMatch(match, next);
    if (isOver(match.status)) {
      finish();
      options.onOver(match);
      return;
    }
    if (match.you.left) {
      if (!waiting) {
        waiting = true;
        closeCamera();
        options.onWaiting(abandonedMessage(pressedLeave, match.you.score));
      }
    } else {
      void startCamera();
    }
    syncChannel();
  };

  const send = (request: Promise<MatchDto>): void => {
    request.then(apply, (error: unknown) => {
      if (done) return;
      if (error instanceof ClientError && error.code === 'not_found') {
        finish();
        options.onGone();
        return;
      }
      // The next report or poll carries the same news.
      console.warn(error);
    });
  };

  const refresh = (): void => {
    pollAt = performance.now();
    send(api.match(matchId));
  };

  const startCamera = async (): Promise<void> => {
    if (loopStarted) return;
    loopStarted = true;
    renderer.drawFullMessage(['Iniciando cámara y detector…']);
    let devices;
    try {
      devices = await acquireDevices();
    } catch (error) {
      console.error(error);
      if (!done && error instanceof DeviceError) renderer.drawFullMessage(error.lines);
      return;
    }
    if (done || waiting) return;
    stopLoop = startGameLoop(renderer, devices, {
      onFrame(t, player) {
        const window = window_();
        const next = stepMatchFrame(counter, player, t, window);
        counter = next.counter;
        const { eligibility } = counter.session.player;
        eligibleOnce ||= eligibility.eligible;

        const phase = matchPhase(window, t);
        const started =
          phase.kind === 'go' || phase.kind === 'playing' || phase.kind === 'collecting';
        if (player) {
          renderer.drawSkeleton(player, eligibility.eligible ? 'player' : 'ineligible');
          if (started) renderer.drawCount(counter.count, player);
        }
        const guide = guideMessage(player !== null, eligibility);
        if (guide && phase.kind !== 'collecting') renderer.drawGuide(guide);
        if (match) {
          const left = match.opponent.leftAt !== null;
          drawBattleHud(canvas, renderer, {
            phase,
            myCount: counter.count,
            opponentName: match.opponent.username,
            opponentScore: left ? match.opponent.score : Math.max(match.opponent.score, liveScore),
            opponentLeft: left,
            opponentReconnecting:
              match.status === 'playing' && opponentSeen && !opponentPresent,
            ready: match.you.ready,
          });
        }
        return { eligibility, step: next.step.cycleStep, autoResetInMs: null, lastEvent: null };
      },
      onFail(lines) {
        releaseDevices();
        renderer.drawFullMessage(lines);
      },
    });
  };

  /** Network and deadlines run on a timer: they must go on even without camera frames. */
  const tick = (): void => {
    if (done) return;
    if (store.get().realtime === 'replaced') {
      // The newer tab plays; two of them must not report.
      finish();
      releaseDevices();
      options.onWaiting(STRINGS.otherTab);
      return;
    }
    const t = performance.now();
    const pollEvery = (ms: number): void => {
      if (pollAt === null || t - pollAt >= ms) refresh();
    };
    if (!match || waiting) return pollEvery(MATCH_POLL_MS);

    if (match.status === 'waiting_ready') {
      const retry = readyAt === null || t - readyAt >= MATCH_POLL_MS;
      if (eligibleOnce && !match.you.ready && retry) {
        readyAt = t;
        send(api.ready(matchId));
      }
      return pollEvery(MATCH_POLL_MS);
    }

    const window = window_();
    if (!window) return;
    const report = stepReporter(reporter, {
      count: counter.count,
      t,
      window,
      finalReceived: match.you.final,
    });
    reporter = report.state;
    if (report.live !== undefined) channel?.sendScore(report.live);
    if (report.official) send(api.score(matchId, report.official));
    if (report.final !== undefined) send(api.final(matchId, { count: report.final }));
    if (t < window.startsAt) pollEvery(MATCH_POLL_MS);
    else if (t >= window.endsAt) pollEvery(COLLECTING_POLL_MS);
  };

  const onNotice = (notice: UserNotice): void => {
    if (done || !('matchId' in notice)) return;
    if (notice.type === 'match.found' || notice.matchId !== matchId) return;
    // The countdown cannot wait for another round trip.
    if (notice.type === 'match.countdown' && match) {
      const { startsAt, endsAt } = notice;
      apply({ ...match, status: 'countdown', startsAt, endsAt });
    } else {
      refresh();
    }
  };

  let synced = store.get().syncCount;
  const unsubscribeStore = store.subscribe(({ syncCount }) => {
    if (done) return;
    syncChannel();
    if (syncCount === synced) return;
    synced = syncCount;
    refresh();
  });
  const unsubscribeNotices = notices.subscribe(onNotice);
  window.addEventListener(
    'keydown',
    // The space bar neither resets the count in a battle nor presses the focused button.
    (event) => {
      if (event.key === KEY_RESET) event.preventDefault();
    },
    { signal: listeners.signal },
  );

  let timer: ReturnType<typeof setInterval> | undefined;
  renderer.drawFullMessage(['Entrando a la batalla…']);
  // The countdown depends on the offset: measure it again before reading any deadline.
  void syncClock()
    .catch((error: unknown) => console.warn(error))
    .then(() => {
      if (done) return;
      timer = setInterval(tick, BATTLE_TICK_MS);
      tick();
    });

  return {
    situation: () => ({ playing: match?.status === 'playing', count: counter.count }),
    leave() {
      pressedLeave = true;
      send(api.leave(matchId));
    },
    release() {
      unsubscribeStore();
      unsubscribeNotices();
      listeners.abort();
      finish();
    },
  };
}
