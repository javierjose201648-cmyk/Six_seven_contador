/** Every visible text of the online screens, in Spanish. */
import type { ClientErrorCode } from '../net/api';
import { SEARCH_MIN_CHARS } from '../../shared/gameRules';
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
  friends: 'Amigos',
  requests: 'Solicitudes',
  received: 'Recibidas',
  sent: 'Enviadas',
  search: 'Buscar',
  searchHint: `Escribe al menos ${SEARCH_MIN_CHARS} letras`,
  nobody: 'Nadie con ese nombre',
  add: 'Agregar',
  accept: 'Aceptar',
  reject: 'Rechazar',
  remove: 'Eliminar',
  challenge: 'Retar',
  rematch: 'Revancha',
  requestSent: 'Solicitud enviada',
  isFriend: 'Amigos',
  noFriends: 'Todavía no tienes amigos. Búscalos por su nombre.',
  noRequests: 'No hay solicitudes pendientes.',
  friendsOnline: 'Amigos en línea',
  nobodyOnline: 'Ningún amigo en línea.',
  inviteFriend: '¿Invitar a un amigo?',
  usernameNotAllowed: 'Ese nombre no se puede usar. Elige otro',
  registerLimit: 'Se crearon demasiadas cuentas desde esta red. Inténtalo en una hora',
  deleteAccount: 'Borrar cuenta',
  confirmDeleteAccount:
    '¿Borrar tu cuenta? Se pierden tu nombre, tus amigos y tus estadísticas. No se puede deshacer.',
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
  request_cooldown: 'Espera 24 horas antes de volver a mandarle una solicitud',
  friend_limit: 'Uno de los dos ya tiene el máximo de amigos',
  pending_limit: 'Tienes demasiadas solicitudes sin responder',
  not_friends: 'Solo puedes retar a tus amigos',
  match_busy: 'No se puede: uno de los dos ya está en una partida',
  invite_pending: 'Ya mandaste un reto: espera la respuesta o cancélalo',
  invite_gone: 'Ese reto ya no está disponible',
  rate_limited: 'Vas muy rápido. Espera un momento e inténtalo de nuevo',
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
