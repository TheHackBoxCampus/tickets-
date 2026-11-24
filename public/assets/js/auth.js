/**
 * auth.js — Control de sesión y autenticación (Google OIDC y Dev Login)
 */
import { api } from './api.js';
import { renderAlert } from './components.js';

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
 * Autenticación de desarrollo rápido
 */
export async function devLogin(identifier) {
  const res = await api.post('/api/v1/auth/dev-login', { identifier });
  if (res.data && res.data.user) {
    currentUser = res.data.user;
    if (res.data.csrf_token) {
      api.setCsrfToken(res.data.csrf_token);
    }
  }
  return res;
}

/**
 * Cierre de sesión seguro
 */
export async function logout() {
  try {
    await api.post('/api/v1/auth/logout', {});
  } finally {
    currentUser = null;
    window.location.href = '/index.html';
  }
}

// Inicialización automática en index.html
if (window.location.pathname.endsWith('index.html') || window.location.pathname === '/') {
  document.addEventListener('DOMContentLoaded', async () => {
    const feedbackEl = document.getElementById('auth-feedback');
    const devLoginForm = document.getElementById('dev-login-form');
    const invitationInput = document.getElementById('invitation-token-input');
    const googleBtn = document.getElementById('btn-google-login');

    // Revisar si viene un error en la URL (?error=...)
    const urlParams = new URLSearchParams(window.location.search);
    const errorFromUrl = urlParams.get('error');
    if (errorFromUrl && feedbackEl) {
      feedbackEl.innerHTML = renderAlert(decodeURIComponent(errorFromUrl));
    }

    // Extraer token de invitación de la URL (?token=...)
    const tokenFromUrl = urlParams.get('token');
    if (tokenFromUrl && invitationInput) {
      invitationInput.value = tokenFromUrl;
      if (feedbackEl && !errorFromUrl) {
        feedbackEl.innerHTML = renderAlert('Token de invitación detectado. Inicia sesión con tu cuenta de Google autorizada.', 'info');
      }
    }

    // Verificar si ya está logueado
    const user = await checkSession();
    if (user) {
      window.location.href = '/dashboard.html';
      return;
    }

    // Manejar clic en Botón de Google Sign-In
    if (googleBtn) {
      googleBtn.addEventListener('click', async () => {
        const token = invitationInput ? invitationInput.value.trim() : '';
        const endpoint = '/api/v1/auth/google-url' + (token ? `?token=${encodeURIComponent(token)}` : '');

        try {
          googleBtn.disabled = true;
          const res = await api.get(endpoint);

          if (res.status === 'success' && res.url) {
            // Redirigir al flujo de autorización de Google
            window.location.href = res.url;
            return;
          }

          if (res.code === 'GOOGLE_NOT_CONFIGURED') {
            if (feedbackEl) {
              feedbackEl.innerHTML = `
                <div class="alert alert-info" style="line-height:1.5;">
                  <strong>Autenticación con Google (OpenID Connect):</strong><br>
                  Para usar el login real de Google, debes ingresar tus credenciales (Client ID y Secret de Google Cloud) en el archivo <code>.env</code>.<br><br>
                  💡 <strong>Para probar la aplicación inmediatamente en local:</strong> Utiliza el <strong>Acceso Rápido de Desarrollo</strong> abajo para iniciar sesión como Administrador, Agente o Solicitante.
                </div>
              `;
            }
          } else {
            if (feedbackEl) feedbackEl.innerHTML = renderAlert(res.message || 'Error al conectar con Google OAuth');
          }
        } catch (err) {
          if (feedbackEl) {
            feedbackEl.innerHTML = renderAlert(err.message || 'Error al iniciar conexión con Google');
          }
        } finally {
          googleBtn.disabled = false;
        }
      });
    }

    // Manejar login rápido de desarrollo
    if (devLoginForm) {
      devLoginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = devLoginForm.querySelector('button[type="submit"]');
        const roleSelect = document.getElementById('dev-role-select');
        const identifier = roleSelect ? roleSelect.value : 'admin@helpdesk.local';

        try {
          if (submitBtn) submitBtn.disabled = true;
          if (feedbackEl) feedbackEl.innerHTML = '';
          await devLogin(identifier);
          window.location.href = '/dashboard.html';
        } catch (err) {
          if (feedbackEl) {
            feedbackEl.innerHTML = renderAlert(err.message || 'Error en inicio de sesión');
          }
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }
  });
}
