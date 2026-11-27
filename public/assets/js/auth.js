/**
 * auth.js — Control de sesión y autenticación mediante Google OIDC + Bearer Invitation Token
 */
import { api } from './api.js';
import { renderAlert } from './components.js';
import { initThemeToggle } from './theme.js';

const INVITATION_STORAGE_KEY = 'hd_invitation_token';
let currentUser = null;

export function getCurrentUser() {
  return currentUser;
}

/**
 * Verifica si hay una sesión activa en el backend
 */
export async function checkSession() {
  try {
    const res = await api.get('/api/v1/auth/me');
    if (res.authenticated && res.user) {
      currentUser = res.user;
      if (res.csrf_token) {
        api.setCsrfToken(res.csrf_token);
      }
      return currentUser;
    }
  } catch {
    currentUser = null;
  }
  return null;
}

/**
 * Cierre de sesión seguro
 */
export async function logout() {
  try {
    await api.post('/api/v1/auth/logout', {});
  } finally {
    currentUser = null;
    sessionStorage.removeItem(INVITATION_STORAGE_KEY);
    window.location.href = '/index.html';
  }
}

/**
 * Captura el token de invitación desde la URL sin exponerlo en inputs visibles
 * y limpia el parámetro de la barra de direcciones.
 */
function captureInvitationTokenFromUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  const tokenFromUrl = urlParams.get('token');

  if (tokenFromUrl && tokenFromUrl.trim() !== '') {
    const cleanToken = tokenFromUrl.trim();
    sessionStorage.setItem(INVITATION_STORAGE_KEY, cleanToken);

    urlParams.delete('token');
    const nextSearch = urlParams.toString();
    const cleanUrl = window.location.pathname + (nextSearch ? `?${nextSearch}` : '');
    window.history.replaceState({}, document.title, cleanUrl);

    return cleanToken;
  }

  return sessionStorage.getItem(INVITATION_STORAGE_KEY) || '';
}

// Inicialización automática en index.html
if (window.location.pathname.endsWith('index.html') || window.location.pathname === '/') {
  document.addEventListener('DOMContentLoaded', async () => {
    initThemeToggle();
    const feedbackEl = document.getElementById('auth-feedback');
    const googleBtn = document.getElementById('btn-google-login');

    const urlParams = new URLSearchParams(window.location.search);
    const errorFromUrl = urlParams.get('error');
    const invitationToken = captureInvitationTokenFromUrl();

    if (errorFromUrl && feedbackEl) {
      feedbackEl.innerHTML = renderAlert(decodeURIComponent(errorFromUrl));
    } else if (invitationToken && feedbackEl) {
      feedbackEl.innerHTML = renderAlert(
        'Invitación verificada. Continúa con tu cuenta de Google autorizada para activar tu acceso.',
        'info',
      );
    }

    // Verificar si ya está logueado
    const user = await checkSession();
    if (user) {
      sessionStorage.removeItem(INVITATION_STORAGE_KEY);
      window.location.href = '/dashboard.html';
      return;
    }

    // Manejar clic en Botón de Google Sign-In enviando el token vía Authorization: Bearer
    if (googleBtn) {
      googleBtn.addEventListener('click', async () => {
        const storedToken = sessionStorage.getItem(INVITATION_STORAGE_KEY) || '';
        const requestOptions = storedToken
          ? { headers: { Authorization: `Bearer ${storedToken}` } }
          : {};

        try {
          googleBtn.disabled = true;
          const res = await api.get('/api/v1/auth/google-url', requestOptions);

          if (res.status === 'success' && res.url) {
            window.location.href = res.url;
            return;
          }

          if (feedbackEl) {
            feedbackEl.innerHTML = renderAlert(
              res.message || 'No fue posible iniciar la autenticación con Google.',
            );
          }
        } catch (err) {
          if (feedbackEl) {
            feedbackEl.innerHTML = renderAlert(
              err.message || 'Error al iniciar conexión con Google.',
            );
          }
        } finally {
          googleBtn.disabled = false;
        }
      });
    }
  });
}
