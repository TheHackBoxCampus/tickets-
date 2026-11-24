/**
 * api.js — Cliente HTTP centralizado con gestión automática de CSRF y sesión
 */

class ApiClient {
  constructor() {
    this.csrfToken = null;
  }

  setCsrfToken(token) {
    this.csrfToken = token;
  }

  async request(endpoint, options = {}) {
    const url = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const headers = {
      'Accept': 'application/json',
      ...(options.headers || {})
    };

    const method = (options.method || 'GET').toUpperCase();

    // Adjuntar CSRF token en métodos que mutan datos
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      if (this.csrfToken) {
        headers['X-CSRF-Token'] = this.csrfToken;
      }
    }

    // Configurar Content-Type si hay body en formato objeto
    if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }

    const config = {
      ...options,
      headers,
      credentials: 'same-origin'
    };

    const response = await fetch(url, config);

    // Intentar leer respuesta JSON
    let data;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      data = { status: response.ok ? 'success' : 'error', message: text };
    }

    // Actualizar token CSRF si la respuesta incluye uno nuevo
    if (data && data.csrf_token) {
      this.setCsrfToken(data.csrf_token);
    } else if (data && data.data && data.data.csrf_token) {
      this.setCsrfToken(data.data.csrf_token);
    }

    if (!response.ok) {
      // Si la sesión expiró (401), redirigir al login si no estamos en index.html
      if (response.status === 401 && !window.location.pathname.endsWith('index.html') && window.location.pathname !== '/') {
        window.location.href = '/index.html';
      }
      const errorMsg = (data && data.message) ? data.message : `Error HTTP ${response.status}`;
      const error = new Error(errorMsg);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  get(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'GET' });
  }

  post(endpoint, body, options = {}) {
    return this.request(endpoint, { ...options, method: 'POST', body });
  }

  put(endpoint, body, options = {}) {
    return this.request(endpoint, { ...options, method: 'PUT', body });
  }

  delete(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  }
}

export const api = new ApiClient();
