/**
 * components.js — Utilidades de renderizado seguro y componentes UI estilo Linear/Plane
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
 * Código corto legible para tarjetas y encabezados (ej. HD-A1B2C3)
 */
export function formatShortCode(uuid) {
  if (!uuid) return 'HD-0000';
  return `HD-${String(uuid).slice(0, 6).toUpperCase()}`;
}

/**
 * Tiempo relativo legible en español
 */
export function formatRelativeTime(dateValue) {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Hace un momento';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `Hace ${diffDays} d`;
  return date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
}

/**
 * Iniciales y tono determinístico de avatar
 */
export function getInitials(name) {
  const clean = String(name || '').trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getAvatarTone(seed) {
  const str = String(seed || '0');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % 6;
  }
  return `avatar-tone-${Math.abs(hash) % 6}`;
}

export function renderAvatar(name, size = 'sm') {
  const safeName = escapeHTML(name || 'Usuario');
  const initials = escapeHTML(getInitials(name));
  const tone = getAvatarTone(name);
  return `<span class="avatar avatar-${escapeHTML(size)} ${tone}" title="${safeName}">${initials}</span>`;
}

/**
 * Ícono de estado estilo Linear/Plane (anillo abierto, parcial, progreso, resuelto)
 */
export function renderStatusIcon(codigo, size = 14) {
  const s = Number(size) || 14;
  switch (codigo) {
    case 'abierto':
      return `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="#0ea5e9" stroke-width="1.8"/></svg>`;
    case 'asignado':
      return `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="#f59e0b" stroke-width="1.8"/><path d="M8 2.5A5.5 5.5 0 0 1 8 13.5Z" fill="#f59e0b"/></svg>`;
    case 'en_proceso':
      return `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="#6366f1" stroke-width="1.8" stroke-dasharray="2.5 2"/><circle cx="8" cy="8" r="2.5" fill="#6366f1"/></svg>`;
    case 'resuelto':
      return `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="#10b981"/><path d="m5.3 8.1 1.8 1.8 3.6-3.7" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    default:
      return `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="#9ca3af" stroke-width="1.8"/></svg>`;
  }
}

/**
 * Señal visual de prioridad (barras estilo referencia UX)
 */
export function renderPrioritySignal(prioridad, withLabel = false) {
  const p = String(prioridad || 'media').toLowerCase();
  const map = {
    baja: { active: 1, color: '#64748b', label: 'Baja' },
    media: { active: 2, color: '#0284c7', label: 'Media' },
    alta: { active: 3, color: '#ea580c', label: 'Alta' },
    critica: { active: 4, color: '#dc2626', label: 'Crítica' },
  };
  const cfg = map[p] || map.media;

  const bars = [
    { x: 1, y: 9, h: 4 },
    { x: 5, y: 7, h: 6 },
    { x: 9, y: 4, h: 9 },
    { x: 13, y: 2, h: 11 },
  ]
    .map((bar, idx) => {
      const fill = idx < cfg.active ? cfg.color : 'var(--prio-bar-inactive)';
      return `<rect x="${bar.x}" y="${bar.y}" width="2.4" height="${bar.h}" rx="0.8" fill="${fill}"/>`;
    })
    .join('');

  const svg = `<svg width="16" height="14" viewBox="0 0 16 14" fill="none" aria-label="Prioridad ${cfg.label}" title="Prioridad: ${cfg.label}">${bars}</svg>`;
  if (!withLabel) return svg;

  return `<span class="chip chip-prio-${escapeHTML(p)}" style="gap:5px;">${svg}<span>${escapeHTML(cfg.label)}</span></span>`;
}

/**
 * Ícono por categoría para colas y tarjetas
 */
export function renderCategoryIcon(nombre) {
  const n = String(nombre || '').toLowerCase();
  if (n.includes('hard')) {
    return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="16" height="12" x="4" y="4" rx="2"/><line x1="2" x2="22" y1="20" y2="20"/></svg>`;
  }
  if (n.includes('soft')) {
    return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`;
  }
  if (n.includes('red')) {
    return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" x2="12.01" y1="20" y2="20"/></svg>`;
  }
  if (n.includes('cuenta') || n.includes('acceso')) {
    return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
  }
  return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/></svg>`;
}

export function renderCategoryChip(idCategoria, nombre) {
  const toneIdx = ((Number(idCategoria) || 5) - 1) % 5 + 1;
  return `<span class="chip chip-cat-${toneIdx}">${renderCategoryIcon(nombre)}<span>${escapeHTML(nombre || 'General')}</span></span>`;
}

/**
 * Badge HTML para un estado
 */
export function renderEstadoBadge(codigo, nombre) {
  const safeCodigo = escapeHTML(codigo || 'abierto');
  const safeNombre = escapeHTML(nombre || codigo || 'Abierto');
  return `<span class="badge badge-${safeCodigo}">${renderStatusIcon(codigo, 11)}<span>${safeNombre}</span></span>`;
}

/**
 * Badge HTML para un rol
 */
export function renderRolBadge(rol) {
  const safeRol = escapeHTML(rol);
  const labels = {
    admin: 'Admin',
    agente: 'Agente',
    solicitante: 'Solicitante',
  };
  return `<span class="badge badge-${safeRol}">${escapeHTML(labels[rol] || rol)}</span>`;
}

/**
 * Spinner de carga
 */
export function renderLoadingSpinner(mensaje = 'Cargando...') {
  return `
    <div class="loading-box">
      <span class="spinner"></span>
      <span>${escapeHTML(mensaje)}</span>
    </div>
  `;
}

/**
 * Contenedor de alerta
 */
export function renderAlert(mensaje, tipo = 'error') {
  return `<div class="alert alert-${escapeHTML(tipo)}">${escapeHTML(mensaje)}</div>`;
}

/**
 * Toast flotante no intrusivo
 */
export function showToast(mensaje, tipo = 'default') {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = `toast ${tipo !== 'default' ? `toast-${tipo}` : ''}`;
  toast.textContent = String(mensaje || '');
  root.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, 3200);
}

/**
 * Modal de confirmación personalizado (reemplaza confirm() nativo)
 */
export function showConfirmModal({
  title = 'Confirmar acción',
  message = '¿Deseas continuar?',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  danger = false,
}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.style.zIndex = '250';
    overlay.innerHTML = `
      <div class="modal-box" style="max-width:420px;">
        <div class="modal-header">
          <h3 style="font-size:var(--font-size-md);">${escapeHTML(title)}</h3>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-confirm-close aria-label="Cerrar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
        </div>
        <div class="modal-body">
          <p style="font-size:var(--font-size-sm); color:var(--color-text-secondary); line-height:1.5;">${escapeHTML(message)}</p>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-confirm-close>${escapeHTML(cancelText)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm-accept>${escapeHTML(confirmText)}</button>
        </div>
      </div>
    `;

    const cleanup = (result) => {
      overlay.remove();
      resolve(result);
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) cleanup(false);
    });
    overlay.querySelectorAll('[data-confirm-close]').forEach((btn) => {
      btn.addEventListener('click', () => cleanup(false));
    });
    overlay.querySelector('[data-confirm-accept]')?.addEventListener('click', () => cleanup(true));

    document.body.appendChild(overlay);
  });
}
