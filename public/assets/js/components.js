/**
 * components.js — Utilidades de renderizado seguro y componentes UI
 */

/**
 * Sanitiza texto para evitar vulnerabilidades XSS (Regla estricta)
 */
export function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Genera el badge HTML para un estado
 */
export function renderEstadoBadge(codigo, nombre) {
  const safeCodigo = escapeHTML(codigo);
  const safeNombre = escapeHTML(nombre || codigo);
  return `<span class="badge badge-${safeCodigo}">${safeNombre}</span>`;
}

/**
 * Genera el badge HTML para un rol
 */
export function renderRolBadge(rol) {
  const safeRol = escapeHTML(rol);
  return `<span class="badge badge-${safeRol}">${safeRol}</span>`;
}

/**
 * Genera el HTML de un spinner de carga
 */
export function renderLoadingSpinner(mensaje = 'Cargando...') {
  return `
    <div style="display:flex; align-items:center; justify-content:center; gap:0.5rem; padding: 2rem; color: var(--color-text-muted);">
      <span class="spinner"></span>
      <span>${escapeHTML(mensaje)}</span>
    </div>
  `;
}

/**
 * Renderiza un contenedor de alerta
 */
export function renderAlert(mensaje, tipo = 'error') {
  return `<div class="alert alert-${escapeHTML(tipo)}">${escapeHTML(mensaje)}</div>`;
}
