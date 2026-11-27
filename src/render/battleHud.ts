/** Scoreboard, timer, 3-2-1 and notices drawn over the video. Readable from 2 m. */
import { TIMER_WARNING_MS } from '../config';
import type { MatchPhase } from '../core/match';
import { formatTimer, frozenHint } from '../ui/battleText';
import type { Renderer } from './renderer';

export interface BattleHudData {
  phase: MatchPhase;
  myCount: number;
  opponentName: string;
  opponentScore: number;
  /** The opponent left and keeps this score (D23). */
  opponentLeft: boolean;
  opponentReconnecting: boolean;
  /** I already said I am ready. */
  ready: boolean;
}

const FONT = 'system-ui, sans-serif';
const LEADER = '#3dffa2';
const PLAIN = '#ffffff';
const WARNING = '#ff5a5a';
const NOTICE = '#ffb020';

export function drawBattleHud(
  canvas: HTMLCanvasElement,
  renderer: Renderer,
  data: BattleHudData,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  const { phase, myCount, opponentScore, opponentName } = data;
  const started = phase.kind === 'go' || phase.kind === 'playing' || phase.kind === 'collecting';

  const text = (value: string, x: number, y: number, size: number, color: string): void => {
    ctx.save();
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 8;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.strokeText(value, x, y);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
    ctx.restore();
  };

  // Below the fps meters, which stay in the top left corner.
  const score = (name: string, count: number, x: number, leads: boolean): void => {
    text(name, x, 96, 36, PLAIN);
    text(started ? String(count) : '–', x, 136, 96, leads ? LEADER : PLAIN);
  };
  score('Tú', myCount, 140, started && myCount > opponentScore);
  score(opponentName, opponentScore, width - 140, started && opponentScore > myCount);
  if (data.opponentLeft) text('abandonó', width - 140, 240, 30, NOTICE);

  const msLeft = phase.kind === 'go' || phase.kind === 'playing' ? phase.msLeft : null;
  if (msLeft !== null) {
    text(formatTimer(msLeft), width / 2, 16, 88, msLeft <= TIMER_WARNING_MS ? WARNING : PLAIN);
  }

  if (data.opponentLeft) {
    text(`${opponentName} abandonó la partida`, width / 2, 116, 32, NOTICE);
    if (started) text(frozenHint(myCount, opponentScore), width / 2, 158, 30, PLAIN);
  } else if (data.opponentReconnecting) {
    text('Tu rival se está reconectando…', width / 2, 116, 32, NOTICE);
  }

  if (phase.kind === 'countdown') {
    text(String(phase.secondsLeft), width / 2, height / 2 - 150, 300, '#ffe14d');
  } else if (phase.kind === 'go') {
    text('¡YA!', width / 2, height / 2 - 110, 220, LEADER);
  } else if (phase.kind === 'getReady') {
    text('¡Prepárate!', width / 2, height / 2 - 60, 110, PLAIN);
  } else if (phase.kind === 'collecting') {
    text('¡Tiempo!', width / 2, height / 2 - 80, 150, '#ffe14d');
  } else if (phase.kind === 'waitingReady') {
    renderer.drawTextBox(
      [data.ready ? `Esperando a ${opponentName}…` : 'Colócate frente a la cámara'],
      { x: width / 2, y: 24, size: 40, color: PLAIN, align: 'center' },
    );
  }
}
