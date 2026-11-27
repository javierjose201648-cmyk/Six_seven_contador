/** Every visible text of the online screens, in Spanish. */
import type { ClientErrorCode } from '../net/api';
import { PASSWORD_MAX, PASSWORD_MIN, USERNAME_MAX, USERNAME_MIN } from '../../shared/username';

export const STRINGS = {
  title: 'Contador 67',
  tagline: 'Reta a tus amigos a ver quién hace más six sevens en 60 segundos',
  createAccount: 'Crear cuenta',
  signIn: 'Iniciar sesión',
  practiceNoAccount: 'Practicar sin cuenta',
  practice: 'Práctica',
  profile: 'Perfil',
  myProfile: 'Mi perfil',
  signOut: 'Cerrar sesión',
  back: 'Volver',
  home: 'Inicio',
  username: 'Nombre de usuario',
  password: 'Contraseña',
  repeatPassword: 'Repite la contraseña',
  keepPassword: 'Guarda tu contraseña: no se puede recuperar.',
  passwordMismatch: 'Las contraseñas no coinciden',
  sending: 'Enviando…',
  loading: 'Cargando…',
  retry: 'Reintentar',
  wins: 'Ganadas',
  losses: 'Perdidas',
  draws: 'Empates',
  winRate: 'Victorias',
  since: 'Cuenta creada el',
  usernameHint: `Usa de ${USERNAME_MIN} a ${USERNAME_MAX} letras, números o _`,
  passwordHint: `Usa de ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres`,
  online: 'En línea',
  offline: 'Fuera de línea',
  reconnecting: 'Sin conexión. Reconectando…',
  otherTab: 'Abriste el juego en otra pestaña. Recarga esta para jugar aquí.',
  cameraCheck: 'Revisar cámara',
  checkCamera: 'Cámara',
  checkDetector: 'Detector',
  checkBody: 'Te vemos de la cabeza a la cadera',
  loadingDetector: 'Cargando el detector…',
  cameraFps: 'Cámara',
  lowLight: 'Poca luz: busca más luz de frente',
  continue: 'Continuar',
  leave: 'Salir',
  cancel: 'Cancelar',
  cancelled: 'La partida se canceló',
  against: 'Contra',
  randomBattle: 'Batalla aleatoria',
  anotherRandom: 'Otra batalla aleatoria',
  searching: 'Buscando rival…',
  fewPlayers: 'Hay pocos jugadores ahora. Seguimos buscando.',
  queueRetrying: 'No se pudo contactar al servidor. Reintentando…',
} as const;

const ERRORS: Record<ClientErrorCode, string> = {
  invalid_username: `Ese nombre no se puede usar. ${STRINGS.usernameHint}`,
  weak_password: STRINGS.passwordHint,
  username_taken: 'Ese nombre ya está ocupado',
  invalid_credentials: 'Usuario o contraseña incorrectos',
  unauthorized: 'Tu sesión terminó. Vuelve a iniciar sesión',
  not_found: 'No se encontró',
  invalid_request: 'No se pudo enviar. Revisa los datos',
  internal_error: 'Algo falló en el servidor. Inténtalo de nuevo',
  offline: 'Sin conexión. Revisa tu internet e inténtalo de nuevo',
  not_configured: 'El modo en línea no está configurado en este equipo',
};

export function errorText(code: ClientErrorCode): string {
  return ERRORS[code] ?? ERRORS.internal_error;
}

/** Share of all matches that were won; a dash before the first match. */
export function winRateText(wins: number, losses: number, draws: number): string {
  const total = wins + losses + draws;
  return total === 0 ? '—' : `${Math.round((100 * wins) / total)} %`;
}

export function dateText(iso: string): string {
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}
