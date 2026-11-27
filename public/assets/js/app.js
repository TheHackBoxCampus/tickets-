/**
 * app.js — Controlador principal del panel HelpDesk (Responsive + Kanban/Lista + RBAC)
 */
import { api } from './api.js';
import { checkSession, logout } from './auth.js';
import { initThemeToggle } from './theme.js';
import {
  escapeHTML,
  formatShortCode,
  formatRelativeTime,
  getInitials,
  getAvatarTone,
  renderAvatar,
  renderStatusIcon,
  renderPrioritySignal,
  renderCategoryIcon,
  renderCategoryChip,
  renderEstadoBadge,
  renderRolBadge,
  renderLoadingSpinner,
  renderAlert,
  showToast,
  showConfirmModal,
} from './components.js';

const TICKET_STATES = [
  { codigo: 'abierto', nombre: 'Abierto' },
  { codigo: 'asignado', nombre: 'Asignado' },
  { codigo: 'en_proceso', nombre: 'En proceso' },
  { codigo: 'resuelto', nombre: 'Resuelto' },
];

const VIEW_META = {
  tickets: {
    title: 'Tickets',
    icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/></svg>',
  },
  dashboard: {
    title: 'Métricas',
    icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>',
  },
  invitaciones: {
    title: 'Invitaciones',
    icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
  },
  usuarios: {
    title: 'Usuarios',
    icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  },
  categorias: {
    title: 'Categorías',
    icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/></svg>',
  },
};

const state = {
  currentUser: null,
  currentView: 'tickets',
  ticketDisplayMode: 'board', // 'board' | 'list'
  mobileBoardEstado: 'abierto',
  categorias: [],
  agentes: [],
  tickets: [],
  filters: {
    search: '',
    prioridad: '',
    idCategoria: '',
    estadoScope: 'all', // 'all' | 'active' | 'resolved' | 'asignado' | 'en_proceso'
    encargadoId: '',
    scopeLabel: '',
  },
  draggedTicketId: null,
};

// ====================================================
// INICIALIZACIÓN
// ====================================================
document.addEventListener('DOMContentLoaded', async () => {
  initThemeToggle();
  state.currentUser = await checkSession();
  if (!state.currentUser) {
    window.location.href = '/index.html';
    return;
  }

  sessionStorage.removeItem('hd_invitation_token');

  hydrateUserHeader();
  setupRoleVisibility();
  setupNavigationEvents();
  setupKeyboardShortcuts();

  await loadBaseData();
  await fetchTickets();
  renderSidebarDynamicSections();
  renderMobileBottomNav();
  renderCurrentView();
});

function hydrateUserHeader() {
  const { nombre, email, rol } = state.currentUser;
  const nameEl = document.getElementById('header-user-name');
  const emailEl = document.getElementById('header-user-email');
  const rolEl = document.getElementById('header-user-rol');
  const avatarEl = document.getElementById('sidebar-user-avatar');

  if (nameEl) nameEl.textContent = nombre;
  if (emailEl) emailEl.textContent = email || '';
  if (rolEl) rolEl.innerHTML = renderRolBadge(rol);
  if (avatarEl) {
    avatarEl.textContent = getInitials(nombre);
    avatarEl.className = `avatar avatar-md ${getAvatarTone(nombre)}`;
  }

  document.getElementById('btn-logout')?.addEventListener('click', () => logout());
}

function setupRoleVisibility() {
  if (state.currentUser.rol === 'admin') {
    document
      .querySelectorAll('#nav-dashboard, #nav-invitaciones, #nav-usuarios, #nav-categorias, #sidebar-invite-shortcut')
      .forEach((el) => {
        el.style.display = 'flex';
      });
  }
}

function setupNavigationEvents() {
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  const openDrawer = () => {
    sidebar?.classList.add('open');
    backdrop?.classList.add('open');
  };

  const closeDrawer = () => {
    sidebar?.classList.remove('open');
    backdrop?.classList.remove('open');
  };

  document.getElementById('btn-mobile-menu')?.addEventListener('click', openDrawer);
  document.getElementById('btn-close-sidebar')?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);

  // Navegación principal sidebar
  document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigateToView(btn.dataset.view);
      closeDrawer();
    });
  });

  // Atajo Invitar miembro en footer
  document.getElementById('sidebar-invite-shortcut')?.addEventListener('click', () => {
    navigateToView('invitaciones');
    closeDrawer();
  });

  // Buscador rápido desde sidebar
  document.getElementById('btn-sidebar-search')?.addEventListener('click', () => {
    closeDrawer();
    if (state.currentView !== 'tickets') {
      navigateToView('tickets');
    }
    setTimeout(() => {
      document.getElementById('ticket-search-input')?.focus();
    }, 60);
  });
}

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (state.currentView !== 'tickets') {
        navigateToView('tickets');
      }
      setTimeout(() => {
        document.getElementById('ticket-search-input')?.focus();
      }, 60);
    } else if (e.key === 'Escape') {
      const modalRoot = document.getElementById('modal-root');
      if (modalRoot && modalRoot.innerHTML.trim() !== '') {
        closeModal();
        return;
      }
      document.getElementById('app-sidebar')?.classList.remove('open');
      document.getElementById('sidebar-backdrop')?.classList.remove('open');
    }
  });
}

function navigateToView(viewName) {
  state.currentView = viewName || 'tickets';
  document.querySelectorAll('#sidebar-nav .nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.view === state.currentView);
  });
  renderMobileBottomNav();
  renderCurrentView();
}

function closeMobileDrawer() {
  document.getElementById('app-sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('open');
}

async function loadBaseData() {
  try {
    const resCat = await api.get('/api/v1/categorias');
    if (resCat.data) state.categorias = resCat.data;
  } catch {
    state.categorias = [];
  }

  if (['admin', 'agente'].includes(state.currentUser.rol)) {
    try {
      const resAge = await api.get('/api/v1/usuarios/agentes');
      if (resAge.data) state.agentes = resAge.data;
    } catch {
      state.agentes = [];
    }
  }
}

async function fetchTickets() {
  try {
    const res = await api.get('/api/v1/tickets');
    state.tickets = res.data || [];
  } catch {
    state.tickets = [];
  }
}

// ====================================================
// SIDEBAR DINÁMICO (Vistas por rol + Colas/Categorías)
// ====================================================
function renderSidebarDynamicSections() {
  const activeCount = state.tickets.filter((t) => t.estado_codigo !== 'resuelto').length;
  const badgeEl = document.getElementById('sidebar-tickets-badge');
  if (badgeEl) {
    badgeEl.textContent = String(activeCount);
    badgeEl.style.display = activeCount > 0 ? 'inline-flex' : 'none';
  }

  const viewsEl = document.getElementById('sidebar-views');
  if (viewsEl) {
    const { rol } = state.currentUser;
    const isScope = (scope) =>
      state.currentView === 'tickets' &&
      state.filters.estadoScope === scope &&
      !state.filters.encargadoId &&
      !state.filters.idCategoria;

    let quickViews = [
      { scope: 'all', label: 'Todos los tickets', count: state.tickets.length },
      { scope: 'active', label: 'Activos', count: activeCount },
      {
        scope: 'resolved',
        label: 'Resueltos',
        count: state.tickets.filter((t) => t.estado_codigo === 'resuelto').length,
      },
    ];

    if (rol === 'agente') {
      quickViews = [
        { scope: 'all', label: 'Todos mis asignados', count: state.tickets.length },
        {
          scope: 'asignado',
          label: 'Pendientes de iniciar',
          count: state.tickets.filter((t) => t.estado_codigo === 'asignado').length,
        },
        {
          scope: 'en_proceso',
          label: 'En proceso',
          count: state.tickets.filter((t) => t.estado_codigo === 'en_proceso').length,
        },
        {
          scope: 'resolved',
          label: 'Resueltos',
          count: state.tickets.filter((t) => t.estado_codigo === 'resuelto').length,
        },
      ];
    }

    let viewsHtml = quickViews
      .map(
        (v) => `
      <button class="nav-item js-quick-view ${isScope(v.scope) ? 'active' : ''}" data-scope="${escapeHTML(v.scope)}" data-label="${escapeHTML(v.label)}" type="button">
        <span class="nav-item-left">
          <span style="width:7px;height:7px;border-radius:50%;background:${v.scope === 'resolved' ? 'var(--status-resuelto)' : v.scope === 'active' || v.scope === 'en_proceso' ? 'var(--status-en-proceso)' : 'var(--color-text-subtle)'};"></span>
          <span class="nav-item-label">${escapeHTML(v.label)}</span>
        </span>
        <span class="nav-count">${v.count}</span>
      </button>
    `,
      )
      .join('');

    // Para Admin: sección por agentes (igual que Views por miembro en ux-referencia.webp)
    if (rol === 'admin' && state.agentes.length > 0) {
      viewsHtml += state.agentes
        .map((a) => {
          const count = state.tickets.filter(
            (t) => String(t.encargado) === String(a.id_usuario) && t.estado_codigo !== 'resuelto',
          ).length;
          const activeAgent =
            state.currentView === 'tickets' && String(state.filters.encargadoId) === String(a.id_usuario);
          return `
            <button class="nav-item js-agent-view ${activeAgent ? 'active' : ''}" data-agent-id="${escapeHTML(a.id_usuario)}" data-agent-name="${escapeHTML(a.nombre)}" type="button">
              <span class="nav-item-left">
                ${renderAvatar(a.nombre, 'xs')}
                <span class="nav-item-label">${escapeHTML(a.nombre)}</span>
              </span>
              <span class="nav-count">${count}</span>
            </button>
          `;
        })
        .join('');
    }

    viewsEl.innerHTML = `
      <div class="sidebar-section-header">
        <span>Vistas</span>
      </div>
      ${viewsHtml}
    `;

    viewsEl.querySelectorAll('.js-quick-view').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filters.estadoScope = btn.dataset.scope;
        state.filters.encargadoId = '';
        state.filters.idCategoria = '';
        state.filters.scopeLabel = btn.dataset.scope === 'all' ? '' : btn.dataset.label;
        navigateToView('tickets');
        renderSidebarDynamicSections();
        closeMobileDrawer();
      });
    });

    viewsEl.querySelectorAll('.js-agent-view').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filters.estadoScope = 'all';
        state.filters.idCategoria = '';
        state.filters.encargadoId = btn.dataset.agentId;
        state.filters.scopeLabel = `Agente: ${btn.dataset.agentName}`;
        navigateToView('tickets');
        renderSidebarDynamicSections();
        closeMobileDrawer();
      });
    });
  }

  // Colas / Categorías en sidebar (Queues)
  const queuesEl = document.getElementById('sidebar-queues');
  if (queuesEl) {
    const activeCats = state.categorias.filter((c) => Number(c.estado) === 1);
    const queuesHtml = activeCats
      .map((c) => {
        const count = state.tickets.filter(
          (t) => String(t.id_categoria) === String(c.id_categoria) && t.estado_codigo !== 'resuelto',
        ).length;
        const isActive =
          state.currentView === 'tickets' && String(state.filters.idCategoria) === String(c.id_categoria);
        return `
          <button class="nav-item js-queue-filter ${isActive ? 'active' : ''}" data-cat-id="${escapeHTML(c.id_categoria)}" data-cat-name="${escapeHTML(c.nombre)}" type="button">
            <span class="nav-item-left">
              <span style="display:inline-flex;color:var(--color-text-muted);">${renderCategoryIcon(c.nombre)}</span>
              <span class="nav-item-label">${escapeHTML(c.nombre)}</span>
            </span>
            <span class="nav-count">${count}</span>
          </button>
        `;
      })
      .join('');

    queuesEl.innerHTML = `
      <div class="sidebar-section-header">
        <span>Colas</span>
      </div>
      ${queuesHtml || '<div style="padding:4px 8px;font-size:12px;color:var(--color-text-subtle);">Sin categorías activas</div>'}
    `;

    queuesEl.querySelectorAll('.js-queue-filter').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filters.estadoScope = 'all';
        state.filters.encargadoId = '';
        state.filters.idCategoria = btn.dataset.catId;
        state.filters.scopeLabel = `Cola: ${btn.dataset.catName}`;
        navigateToView('tickets');
        renderSidebarDynamicSections();
        closeMobileDrawer();
      });
    });
  }
}

// ====================================================
// BARRA INFERIOR MÓVIL (Acceso rápido proporcional al rol)
// ====================================================
function renderMobileBottomNav() {
  const nav = document.getElementById('mobile-bottom-nav');
  if (!nav || !state.currentUser) return;

  const { rol } = state.currentUser;

  if (rol === 'admin') {
    nav.innerHTML = `
      <button class="mobile-bottom-btn ${state.currentView === 'tickets' ? 'active' : ''}" data-mview="tickets" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/></svg>
        <span>Tickets</span>
      </button>
      <button class="mobile-bottom-btn ${state.currentView === 'dashboard' ? 'active' : ''}" data-mview="dashboard" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>
        <span>Métricas</span>
      </button>
      <button class="mobile-bottom-btn ${state.currentView === 'invitaciones' ? 'active' : ''}" data-mview="invitaciones" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
        <span>Invitar</span>
      </button>
      <button class="mobile-bottom-btn ${state.currentView === 'usuarios' ? 'active' : ''}" data-mview="usuarios" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
        <span>Usuarios</span>
      </button>
      <button class="mobile-bottom-btn" data-maction="drawer" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
        <span>Más</span>
      </button>
    `;
  } else {
    nav.innerHTML = `
      <button class="mobile-bottom-btn ${state.currentView === 'tickets' && state.filters.estadoScope === 'all' ? 'active' : ''}" data-maction="all-tickets" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/></svg>
        <span>${rol === 'agente' ? 'Asignados' : 'Mis Tickets'}</span>
      </button>
      <button class="mobile-bottom-btn ${state.filters.estadoScope === 'active' ? 'active' : ''}" data-maction="active-tickets" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>
        <span>Activos</span>
      </button>
      <button class="mobile-bottom-btn" data-maction="new-ticket" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>
        <span>Nuevo</span>
      </button>
      <button class="mobile-bottom-btn" data-maction="drawer" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
        <span>Colas</span>
      </button>
    `;
  }

  nav.querySelectorAll('[data-mview]').forEach((btn) => {
    btn.addEventListener('click', () => navigateToView(btn.dataset.mview));
  });

  nav.querySelectorAll('[data-maction]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.maction;
      if (action === 'drawer') {
        document.getElementById('app-sidebar')?.classList.add('open');
        document.getElementById('sidebar-backdrop')?.classList.add('open');
      } else if (action === 'new-ticket') {
        showNuevoTicketModal();
      } else if (action === 'all-tickets') {
        state.filters.estadoScope = 'all';
        state.filters.scopeLabel = '';
        navigateToView('tickets');
        renderSidebarDynamicSections();
      } else if (action === 'active-tickets') {
        state.filters.estadoScope = 'active';
        state.filters.scopeLabel = 'Activos';
        navigateToView('tickets');
        renderSidebarDynamicSections();
      }
    });
  });
}

// ====================================================
// RENDERIZADOR PRINCIPAL DE VISTAS
// ====================================================
function renderCurrentView() {
  const container = document.getElementById('view-container');
  const toolbarSlot = document.getElementById('workspace-toolbar-slot');
  const viewScroll = document.getElementById('view-scroll');
  const topbarIcon = document.getElementById('topbar-icon');
  const topbarTitle = document.getElementById('topbar-title');
  const filterPill = document.getElementById('topbar-filter-pill');
  const topbarActions = document.getElementById('topbar-actions');

  if (!container) return;

  const meta = VIEW_META[state.currentView] || VIEW_META.tickets;
  if (topbarIcon) topbarIcon.innerHTML = meta.icon;
  if (topbarTitle) topbarTitle.textContent = meta.title;

  if (filterPill) {
    if (state.currentView === 'tickets' && state.filters.scopeLabel) {
      filterPill.innerHTML = `
        <span class="chip chip-neutral" style="gap:5px;">
          <span>${escapeHTML(state.filters.scopeLabel)}</span>
          <button type="button" id="btn-clear-scope" style="border:none;background:transparent;cursor:pointer;display:inline-flex;padding:0;color:var(--color-text-muted);" aria-label="Quitar vista">✕</button>
        </span>
      `;
      document.getElementById('btn-clear-scope')?.addEventListener('click', () => {
        state.filters.estadoScope = 'all';
        state.filters.encargadoId = '';
        state.filters.idCategoria = '';
        state.filters.scopeLabel = '';
        renderSidebarDynamicSections();
        renderCurrentView();
      });
    } else {
      filterPill.innerHTML = '';
    }
  }

  if (state.currentView !== 'tickets') {
    if (toolbarSlot) toolbarSlot.innerHTML = '';
    viewScroll?.classList.remove('board-mode');
  }

  if (topbarActions) {
    if (state.currentView === 'tickets') {
      topbarActions.innerHTML = `
        <button id="btn-nuevo-ticket" class="btn btn-primary" type="button">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
          <span>Nuevo ticket</span>
        </button>
      `;
      document.getElementById('btn-nuevo-ticket')?.addEventListener('click', () => showNuevoTicketModal());
    } else {
      topbarActions.innerHTML = '';
    }
  }

  switch (state.currentView) {
    case 'tickets':
      renderTicketsView(container);
      break;
    case 'dashboard':
      renderDashboardView(container);
      break;
    case 'invitaciones':
      renderInvitacionesView(container);
      break;
    case 'usuarios':
      renderUsuariosView(container);
      break;
    case 'categorias':
      renderCategoriasView(container);
      break;
    default:
      renderTicketsView(container);
  }
}

// ====================================================
// VISTA: TICKETS (TABLERO KANBAN + LISTA + FILTROS)
// ====================================================
function getFilteredTickets() {
  const q = state.filters.search.trim().toLowerCase();
  return state.tickets.filter((t) => {
    if (state.filters.estadoScope === 'active' && t.estado_codigo === 'resuelto') return false;
    if (state.filters.estadoScope === 'resolved' && t.estado_codigo !== 'resuelto') return false;
    if (state.filters.estadoScope === 'asignado' && t.estado_codigo !== 'asignado') return false;
    if (state.filters.estadoScope === 'en_proceso' && t.estado_codigo !== 'en_proceso') return false;

    if (state.filters.encargadoId && String(t.encargado) !== String(state.filters.encargadoId)) return false;
    if (state.filters.idCategoria && String(t.id_categoria) !== String(state.filters.idCategoria)) return false;
    if (state.filters.prioridad && t.prioridad !== state.filters.prioridad) return false;

    if (q) {
      const hay = [
        t.titulo,
        t.id_ticket,
        formatShortCode(t.id_ticket),
        t.categoria_nombre,
        t.solicitante_nombre,
        t.encargado_nombre || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

async function renderTicketsView(container, reloadFromApi = true) {
  const toolbarSlot = document.getElementById('workspace-toolbar-slot');
  const viewScroll = document.getElementById('view-scroll');

  renderTicketsToolbar(toolbarSlot);
  viewScroll?.classList.toggle('board-mode', state.ticketDisplayMode === 'board');

  if (reloadFromApi) {
    container.innerHTML = renderLoadingSpinner('Cargando tickets...');
    try {
      await fetchTickets();
      renderSidebarDynamicSections();
      renderTicketsToolbar(toolbarSlot);
    } catch (err) {
      container.innerHTML = renderAlert(err.message);
      return;
    }
  }

  renderTicketsContent(container);
}

function renderTicketsToolbar(slot) {
  if (!slot) return;

  const catOpts = state.categorias
    .filter((c) => Number(c.estado) === 1)
    .map(
      (c) =>
        `<option value="${escapeHTML(c.id_categoria)}" ${String(state.filters.idCategoria) === String(c.id_categoria) ? 'selected' : ''}>${escapeHTML(c.nombre)}</option>`,
    )
    .join('');

  const hasActiveFilter =
    Boolean(state.filters.search) ||
    Boolean(state.filters.prioridad) ||
    Boolean(state.filters.idCategoria) ||
    state.filters.estadoScope !== 'all' ||
    Boolean(state.filters.encargadoId);

  slot.innerHTML = `
    <div class="workspace-toolbar">
      <div class="toolbar-filters">
        <div class="toolbar-search-box">
          <span class="toolbar-search-icon">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </span>
          <input
            id="ticket-search-input"
            class="toolbar-search-input"
            type="search"
            placeholder="Filtrar por título, código o persona..."
            value="${escapeHTML(state.filters.search)}"
          >
        </div>

        <select id="filter-prioridad" class="toolbar-select" aria-label="Filtrar por prioridad">
          <option value="">Prioridad: Todas</option>
          <option value="critica" ${state.filters.prioridad === 'critica' ? 'selected' : ''}>Crítica</option>
          <option value="alta" ${state.filters.prioridad === 'alta' ? 'selected' : ''}>Alta</option>
          <option value="media" ${state.filters.prioridad === 'media' ? 'selected' : ''}>Media</option>
          <option value="baja" ${state.filters.prioridad === 'baja' ? 'selected' : ''}>Baja</option>
        </select>

        <select id="filter-categoria" class="toolbar-select" aria-label="Filtrar por categoría">
          <option value="">Categoría: Todas</option>
          ${catOpts}
        </select>

        ${hasActiveFilter
      ? '<button id="btn-reset-filters" class="btn btn-ghost btn-sm" type="button">Limpiar</button>'
      : ''
    }
      </div>

      <div class="segmented-control" role="group" aria-label="Modo de vista">
        <button class="segmented-btn ${state.ticketDisplayMode === 'board' ? 'active' : ''}" data-display="board" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="7" height="16" x="3" y="4" rx="1"/><rect width="7" height="10" x="14" y="4" rx="1"/></svg>
          <span>Tablero</span>
        </button>
        <button class="segmented-btn ${state.ticketDisplayMode === 'list' ? 'active' : ''}" data-display="list" type="button">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/></svg>
          <span>Lista</span>
        </button>
      </div>
    </div>
  `;

  document.getElementById('ticket-search-input')?.addEventListener('input', (e) => {
    state.filters.search = e.target.value;
    renderTicketsContent(document.getElementById('view-container'));
  });

  document.getElementById('filter-prioridad')?.addEventListener('change', (e) => {
    state.filters.prioridad = e.target.value;
    renderTicketsContent(document.getElementById('view-container'));
  });

  document.getElementById('filter-categoria')?.addEventListener('change', (e) => {
    state.filters.idCategoria = e.target.value;
    state.filters.scopeLabel = '';
    renderSidebarDynamicSections();
    renderTicketsContent(document.getElementById('view-container'));
  });

  document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
    state.filters = {
      search: '',
      prioridad: '',
      idCategoria: '',
      estadoScope: 'all',
      encargadoId: '',
      scopeLabel: '',
    };
    renderSidebarDynamicSections();
    renderCurrentView();
  });

  slot.querySelectorAll('.segmented-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ticketDisplayMode = btn.dataset.display;
      document
        .getElementById('view-scroll')
        ?.classList.toggle('board-mode', state.ticketDisplayMode === 'board');
      renderTicketsToolbar(slot);
      renderTicketsContent(document.getElementById('view-container'));
    });
  });
}

function renderTicketsContent(container) {
  if (!container) return;
  const filtered = getFilteredTickets();

  if (state.tickets.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p style="font-weight:600; color:var(--color-text-main); margin-bottom:6px;">No hay tickets registrados aún</p>
        <p style="font-size:var(--font-size-xs); margin-bottom:var(--space-4);">Crea la primera solicitud para comenzar el seguimiento en el tablero.</p>
        <button id="btn-empty-new-ticket" class="btn btn-primary" type="button">+ Nuevo ticket</button>
      </div>
    `;
    document.getElementById('btn-empty-new-ticket')?.addEventListener('click', () => showNuevoTicketModal());
    return;
  }

  if (state.ticketDisplayMode === 'list') {
    renderTicketsList(container, filtered);
  } else {
    renderTicketsKanban(container, filtered);
  }
}

function renderTicketsKanban(container, tickets) {
  const canDrag = ['admin', 'agente'].includes(state.currentUser.rol);

  const mobileTabsHtml = TICKET_STATES.map((st) => {
    const count = tickets.filter((t) => t.estado_codigo === st.codigo).length;
    const isActive = state.mobileBoardEstado === st.codigo;
    return `
      <button class="mobile-status-pill ${isActive ? 'active' : ''}" data-mobile-col="${escapeHTML(st.codigo)}" type="button">
        ${renderStatusIcon(st.codigo, 12)}
        <span>${escapeHTML(st.nombre)}</span>
        <span class="tabular" style="opacity:0.75;">${count}</span>
      </button>
    `;
  }).join('');

  const columnsHtml = TICKET_STATES.map((st) => {
    const colTickets = tickets.filter((t) => t.estado_codigo === st.codigo);
    const mobileHiddenClass = state.mobileBoardEstado === st.codigo ? '' : 'mobile-hidden';

    const cardsHtml = colTickets.length
      ? colTickets.map((t) => renderKanbanCard(t, canDrag)).join('')
      : `<div class="kanban-empty-drop">${canDrag ? 'Arrastra un ticket aquí' : 'Sin tickets en este estado'}</div>`;

    return `
      <section class="kanban-column ${mobileHiddenClass}" data-estado-col="${escapeHTML(st.codigo)}">
        <header class="kanban-col-header">
          <div class="kanban-col-title-wrap">
            ${renderStatusIcon(st.codigo, 15)}
            <h2 class="kanban-col-title">${escapeHTML(st.nombre)}</h2>
            <span class="kanban-col-count">${colTickets.length}</span>
          </div>
        </header>
        <div class="kanban-col-body">
          ${cardsHtml}
        </div>
      </section>
    `;
  }).join('');

  container.innerHTML = `
    <div class="mobile-status-tabs">${mobileTabsHtml}</div>
    <div class="kanban-board">${columnsHtml}</div>
  `;

  // Cambio de columna visible en móvil
  container.querySelectorAll('.mobile-status-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      state.mobileBoardEstado = pill.dataset.mobileCol;
      renderTicketsKanban(container, tickets);
    });
  });

  // Abrir detalle al pulsar tarjeta
  container.querySelectorAll('.ticket-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.js-card-menu')) {
        e.stopPropagation();
      }
      showDetalleTicketModal(card.dataset.ticketId);
    });

    if (canDrag) {
      card.addEventListener('dragstart', (e) => {
        state.draggedTicketId = card.dataset.ticketId;
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', card.dataset.ticketId);
        }
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        state.draggedTicketId = null;
        container.querySelectorAll('.kanban-column').forEach((col) => col.classList.remove('drag-over'));
      });
    }
  });

  if (canDrag) {
    container.querySelectorAll('.kanban-column').forEach((col) => {
      col.addEventListener('dragover', (e) => {
        e.preventDefault();
        col.classList.add('drag-over');
      });

      col.addEventListener('dragleave', () => {
        col.classList.remove('drag-over');
      });

      col.addEventListener('drop', async (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        const ticketId = state.draggedTicketId || e.dataTransfer?.getData('text/plain');
        const targetEstado = col.dataset.estadoCol;
        if (!ticketId || !targetEstado) return;

        await handleKanbanDrop(ticketId, targetEstado);
      });
    });
  }
}

function renderKanbanCard(t, canDrag) {
  const shortCode = formatShortCode(t.id_ticket);
  const assigneeHtml = t.encargado_nombre
    ? `
      <div class="ticket-assignee-wrap">
        ${renderAvatar(t.encargado_nombre, 'xs')}
        <span class="ticket-assignee-name">${escapeHTML(t.encargado_nombre)}</span>
      </div>
    `
    : `<span style="color:var(--color-text-subtle);">Sin asignar</span>`;

  return `
    <article
      class="ticket-card"
      data-ticket-id="${escapeHTML(t.id_ticket)}"
      ${canDrag ? 'draggable="true"' : ''}
    >
      <div class="ticket-card-top">
        <div class="ticket-card-meta">
          ${renderPrioritySignal(t.prioridad)}
          <span class="ticket-code">${escapeHTML(shortCode)}</span>
          <span class="meta-dot">·</span>
          <span class="ticket-cat-inline" title="${escapeHTML(t.categoria_nombre)}">
            ${renderCategoryIcon(t.categoria_nombre)}
            <span>${escapeHTML(t.categoria_nombre)}</span>
          </span>
        </div>
        <button class="btn btn-ghost btn-icon-sm js-card-menu" type="button" aria-label="Abrir detalle">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
        </button>
      </div>

      <h3 class="ticket-card-title">${escapeHTML(t.titulo)}</h3>

      <div class="ticket-card-chips">
        ${renderCategoryChip(t.id_categoria, t.categoria_nombre)}
        ${renderPrioritySignal(t.prioridad, true)}
        <span class="chip chip-neutral" title="Solicitante">${escapeHTML(t.solicitante_nombre)}</span>
      </div>

      <div class="ticket-card-footer">
        ${assigneeHtml}
        <span>${escapeHTML(formatRelativeTime(t.fecha_creacion))}</span>
      </div>
    </article>
  `;
}

async function handleKanbanDrop(ticketId, targetEstado) {
  const ticket = state.tickets.find((t) => t.id_ticket === ticketId);
  if (!ticket || ticket.estado_codigo === targetEstado) return;

  // Si Admin mueve un ticket sin encargado hacia 'asignado', abrir modal para elegir agente
  if (state.currentUser.rol === 'admin' && targetEstado === 'asignado' && !ticket.encargado) {
    showToast('Selecciona un agente para asignar este ticket.');
    showDetalleTicketModal(ticketId);
    return;
  }

  try {
    await api.post(`/api/v1/tickets/${ticketId}/estado`, { estado: targetEstado });
    showToast(`Ticket movido a ${targetEstado.replace('_', ' ')}`, 'success');
    await renderTicketsView(document.getElementById('view-container'), true);
  } catch (err) {
    showToast(err.message, 'error');
    if (targetEstado === 'resuelto' || err.message.includes('RN-20')) {
      showDetalleTicketModal(ticketId);
    }
  }
}

function renderTicketsList(container, tickets) {
  if (!tickets.length) {
    container.innerHTML = `
      <div class="empty-state">
        <p style="font-weight:600; color:var(--color-text-main);">Sin coincidencias</p>
        <p style="font-size:var(--font-size-xs); margin-top:4px;">Prueba ajustando los filtros de búsqueda, prioridad o categoría.</p>
      </div>
    `;
    return;
  }

  const rowsHtml = tickets
    .map(
      (t) => `
      <tr class="row-clickable js-ticket-row" data-id="${escapeHTML(t.id_ticket)}">
        <td class="mono" style="font-size:var(--font-size-xs);color:var(--color-text-muted);white-space:nowrap;">${escapeHTML(formatShortCode(t.id_ticket))}</td>
        <td>
          <div style="font-weight:600;color:var(--color-text-main);">${escapeHTML(t.titulo)}</div>
        </td>
        <td>${renderCategoryChip(t.id_categoria, t.categoria_nombre)}</td>
        <td>${renderPrioritySignal(t.prioridad, true)}</td>
        <td>${renderEstadoBadge(t.estado_codigo, t.estado_nombre)}</td>
        <td>
          <div style="display:flex;align-items:center;gap:6px;">
            ${renderAvatar(t.solicitante_nombre, 'xs')}
            <span>${escapeHTML(t.solicitante_nombre)}</span>
          </div>
        </td>
        <td>
          ${t.encargado_nombre
          ? `<div style="display:flex;align-items:center;gap:6px;">${renderAvatar(t.encargado_nombre, 'xs')}<span>${escapeHTML(t.encargado_nombre)}</span></div>`
          : '<span style="color:var(--color-text-subtle);">Sin asignar</span>'
        }
        </td>
        <td style="color:var(--color-text-muted);white-space:nowrap;">${escapeHTML(formatRelativeTime(t.fecha_creacion))}</td>
        <td>
          <button class="btn btn-secondary btn-sm js-ver-detalle" data-id="${escapeHTML(t.id_ticket)}" type="button">Abrir</button>
        </td>
      </tr>
    `,
    )
    .join('');

  const mobileCardsHtml = tickets
    .map(
      (t) => `
      <article class="mobile-record-card js-ticket-row" data-id="${escapeHTML(t.id_ticket)}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;align-items:center;gap:6px;">
            ${renderPrioritySignal(t.prioridad)}
            <span class="ticket-code">${escapeHTML(formatShortCode(t.id_ticket))}</span>
          </div>
          ${renderEstadoBadge(t.estado_codigo, t.estado_nombre)}
        </div>
        <div style="font-weight:600;font-size:var(--font-size-sm);color:var(--color-text-main);">${escapeHTML(t.titulo)}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${renderCategoryChip(t.id_categoria, t.categoria_nombre)}
          ${renderPrioritySignal(t.prioridad, true)}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:var(--font-size-xs);color:var(--color-text-muted);padding-top:6px;border-top:1px solid var(--color-border-subtle);">
          <span>${t.encargado_nombre ? `Agente: ${escapeHTML(t.encargado_nombre)}` : 'Sin asignar'}</span>
          <span>${escapeHTML(formatRelativeTime(t.fecha_creacion))}</span>
        </div>
      </article>
    `,
    )
    .join('');

  container.innerHTML = `
    <div class="table-container desktop-table">
      <table>
        <thead>
          <tr>
            <th>Código</th>
            <th>Incidente</th>
            <th>Categoría</th>
            <th>Prioridad</th>
            <th>Estado</th>
            <th>Solicitante</th>
            <th>Agente</th>
            <th>Creado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="mobile-cards-list">${mobileCardsHtml}</div>
  `;

  container.querySelectorAll('.js-ticket-row').forEach((row) => {
    row.addEventListener('click', () => showDetalleTicketModal(row.dataset.id));
  });
}

// ====================================================
// MODAL: NUEVO TICKET
// ====================================================
function showNuevoTicketModal() {
  const modalRoot = document.getElementById('modal-root');
  const activeCats = state.categorias.filter((c) => Number(c.estado) === 1);
  const catOptions = activeCats
    .map((c) => `<option value="${escapeHTML(c.id_categoria)}">${escapeHTML(c.nombre)}</option>`)
    .join('');

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-new-title">
        <div class="modal-header">
          <div>
            <h3 id="modal-new-title" style="font-size:var(--font-size-md);">Nuevo Ticket de Soporte</h3>
            <p style="font-size:var(--font-size-xs);color:var(--color-text-muted);margin-top:2px;">Describe la incidencia para asignarla a la cola correspondiente.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" id="btn-cerrar-modal" aria-label="Cerrar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
        </div>

        <form id="form-nuevo-ticket" style="display:flex;flex-direction:column;flex:1;min-height:0;">
          <div class="modal-body">
            <div id="modal-feedback"></div>

            <div class="form-group">
              <label class="form-label" for="ticket-titulo">Título del incidente</label>
              <input type="text" id="ticket-titulo" class="form-input" required maxlength="128" placeholder="Ej. Sin acceso a VPN corporativa">
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label class="form-label" for="ticket-cat">Categoría / Cola</label>
                <select id="ticket-cat" class="form-select" required>
                  ${catOptions}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" for="ticket-prio">Prioridad</label>
                <select id="ticket-prio" class="form-select">
                  <option value="baja">Baja</option>
                  <option value="media" selected>Media</option>
                  <option value="alta">Alta</option>
                  <option value="critica">Crítica</option>
                </select>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="ticket-desc">Descripción detallada</label>
              <textarea id="ticket-desc" class="form-textarea" required placeholder="Indica qué ocurrió, mensajes de error y pasos realizados..."></textarea>
            </div>
            <div class="form-group" style="margin-bottom:0;margin-top:var(--space-3);">
              <label class="form-label" for="ticket-imagen">Imagen adjunta (opcional)</label>
              <input type="file" id="ticket-imagen" class="sr-only" accept="image/jpeg,image/png,image/webp,image/gif">
              <div id="ticket-file-zone" class="file-upload-zone" tabindex="0" role="button" aria-label="Seleccionar imagen adjunta">
                <div class="file-upload-info">
                  <span id="ticket-file-preview" class="file-upload-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
                  </span>
                  <div class="file-upload-text">
                    <div class="file-upload-status">✓ Imagen lista para subir</div>
                    <div id="ticket-file-name" class="file-upload-title">Subir o arrastrar captura</div>
                    <div id="ticket-file-meta" class="file-upload-hint">JPG, PNG, WEBP o GIF · Máx. 5 MB</div>
                  </div>
                </div>
                <div class="file-upload-actions">
                  <span id="btn-select-imagen" class="btn btn-secondary btn-sm">Elegir</span>
                  <button type="button" id="btn-clear-imagen" class="btn btn-danger-outline btn-sm" style="display:none;">Quitar</button>
                </div>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" id="btn-cancel-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary" id="btn-submit-ticket">Crear ticket</button>
          </div>
        </form>
      </div>
    </div>
  `;

  bindModalCloseHandlers();

  // funcion de mueve y arrastre y previsualizador 
    const fileInput = document.getElementById('ticket-imagen');
    const fileZone = document.getElementById('ticket-file-zone');
    const fileNameEl = document.getElementById('ticket-file-name');
    const fileMetaEl = document.getElementById('ticket-file-meta');
    const filePreviewEl = document.getElementById('ticket-file-preview');
    const selectFileBtn = document.getElementById('btn-select-imagen');
    const clearFileBtn = document.getElementById('btn-clear-imagen');
    const defaultIconSvg = filePreviewEl?.innerHTML || '';
    let previewObjectUrl = null;

    const updateFileUI = (file) => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
      }

      if (!file) {
        fileZone?.classList.remove('has-file');
        if (fileNameEl) fileNameEl.textContent = 'Subir o arrastrar captura';
        if (fileMetaEl) fileMetaEl.textContent = 'JPG, PNG, WEBP o GIF · Máx. 5 MB';
        if (filePreviewEl) filePreviewEl.innerHTML = defaultIconSvg;
        if (selectFileBtn) selectFileBtn.textContent = 'Elegir';
        if (clearFileBtn) clearFileBtn.style.display = 'none';
        return;
      }

      const sizeKb = file.size < 1024 * 1024
        ? `${Math.max(1, Math.round(file.size / 1024))} KB`
        : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

      fileZone?.classList.add('has-file');
      if (fileNameEl) fileNameEl.textContent = file.name;
      if (fileMetaEl) fileMetaEl.textContent = sizeKb;
      if (selectFileBtn) selectFileBtn.textContent = 'Cambiar';
      if (clearFileBtn) clearFileBtn.style.display = 'inline-flex';

      if (filePreviewEl && file.type.startsWith('image/')) {
        previewObjectUrl = URL.createObjectURL(file);
        filePreviewEl.innerHTML = `<img src="${previewObjectUrl}" alt="Vista previa">`;
      }
    };

    fileZone?.addEventListener('click', (e) => {
      if (e.target.closest('#btn-clear-imagen')) return;
      fileInput?.click();
    });

    fileZone?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput?.click();
      }
    });

    fileZone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      fileZone.classList.add('is-dragover');
    });

    fileZone?.addEventListener('dragleave', () => {
      fileZone.classList.remove('is-dragover');
    });

    fileZone?.addEventListener('drop', (e) => {
      e.preventDefault();
      fileZone.classList.remove('is-dragover');
      if (e.dataTransfer?.files?.length && fileInput) {
        fileInput.files = e.dataTransfer.files;
        updateFileUI(e.dataTransfer.files[0]);
      }
    });

    fileInput?.addEventListener('change', () => {
      updateFileUI(fileInput.files?.[0] || null);
    });

    clearFileBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (fileInput) fileInput.value = '';
      updateFileUI(null);
    });

  document.getElementById('form-nuevo-ticket')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('btn-submit-ticket');
    const formData = new FormData();
    formData.append('titulo', document.getElementById('ticket-titulo').value);
    formData.append('id_categoria', document.getElementById('ticket-cat').value);
    formData.append('prioridad', document.getElementById('ticket-prio').value);
    formData.append('descripcion', document.getElementById('ticket-desc').value);

    const fileInput = document.getElementById('ticket-imagen');
    if (fileInput?.files && fileInput.files[0]) {
      formData.append('imagen', fileInput.files[0]);
    }

    try {
      if (submitBtn) submitBtn.disabled = true;
      await api.post('/api/v1/tickets', formData);
      closeModal();
      showToast('Ticket registrado exitosamente.', 'success');
      await renderTicketsView(document.getElementById('view-container'), true);
    } catch (err) {
      document.getElementById('modal-feedback').innerHTML = renderAlert(err.message);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

// ====================================================
// MODAL: DETALLE DE TICKET (Proporcional a los 3 roles)
// ====================================================
async function showDetalleTicketModal(idTicket) {
  const modalRoot = document.getElementById('modal-root');
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-box modal-wide">
        <div class="modal-body">${renderLoadingSpinner('Cargando detalle del ticket...')}</div>
      </div>
    </div>
  `;

  try {
    const res = await api.get(`/api/v1/tickets/${idTicket}`);
    const { ticket, intervenciones, comentarios, historial } = res.data;
    const { rol, id_usuario } = state.currentUser;

    // Stepper visual de progreso
    const stateOrder = ['abierto', 'asignado', 'en_proceso', 'resuelto'];
    const currentIdx = stateOrder.indexOf(ticket.estado_codigo);
    const stepperHtml = TICKET_STATES.map((st, idx) => {
      const cls = idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : '';
      return `
        <div class="lifecycle-step ${cls}">
          ${renderStatusIcon(st.codigo, 13)}
          <span>${escapeHTML(st.nombre)}</span>
        </div>
      `;
    }).join('');

    // Panel Admin: Asignación + Cambio de estado
    let adminPanelHtml = '';
    if (rol === 'admin') {
      const opts = state.agentes
        .map(
          (a) => `
          <option value="${escapeHTML(a.id_usuario)}" ${String(ticket.encargado) === String(a.id_usuario) ? 'selected' : ''}>
            ${escapeHTML(a.nombre)} (${escapeHTML(a.email)})
          </option>
        `,
        )
        .join('');

      const stateOpts = TICKET_STATES.map(
        (st) =>
          `<option value="${escapeHTML(st.codigo)}" ${ticket.estado_codigo === st.codigo ? 'selected' : ''}>${escapeHTML(st.nombre)}</option>`,
      ).join('');

      adminPanelHtml = `
        <div class="action-panel">
          <div class="detail-section-title">Gestión Administrativa</div>
          <form id="form-asignar-agente" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <select id="select-agente" class="form-select" style="flex:1;min-width:190px;" required>
              <option value="">Seleccionar agente técnico...</option>
              ${opts}
            </select>
            <button type="submit" class="btn btn-primary">Asignar agente</button>
          </form>
          <form id="form-cambiar-estado" style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="select-estado" class="form-select" style="flex:1;min-width:190px;">
              ${stateOpts}
            </select>
            <button type="submit" class="btn btn-secondary">Actualizar estado</button>
          </form>
        </div>
      `;
    }

    // Panel Agente: Intervención técnica (RN-20)
    let agentePanelHtml = '';
    if (rol === 'agente' && Number(ticket.encargado) === Number(id_usuario) && Number(ticket.es_final) !== 1) {
      agentePanelHtml = `
        <div class="action-panel">
          <div class="detail-section-title">Registrar Intervención Técnica</div>
          <form id="form-intervencion">
            <div class="form-group" style="margin-bottom:var(--space-3);">
              <label class="form-label" for="intervencion-tipo">Tipo de intervención</label>
              <select id="intervencion-tipo" class="form-select">
                <option value="diagnostico">Diagnóstico inicial</option>
                <option value="avance">Avance / Seguimiento</option>
                <option value="solucion">Solución final (Resuelve el ticket)</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:var(--space-3);">
              <label class="form-label" for="intervencion-desc">Detalle técnico</label>
              <textarea id="intervencion-desc" class="form-textarea" required placeholder="Describe las pruebas realizadas, hallazgos o solución aplicada..."></textarea>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <label style="display:flex;align-items:center;gap:7px;font-size:var(--font-size-xs);color:var(--color-text-secondary);cursor:pointer;">
                <input type="checkbox" id="intervencion-solucion">
                <span>Marcar como solución definitiva (RN-20)</span>
              </label>
              <button type="submit" class="btn btn-primary">Guardar intervención</button>
            </div>
          </form>
        </div>
      `;
    }

    const intervencionesHtml = intervenciones.length
      ? intervenciones
        .map(
          (i) => `
          <div class="intervention-item ${Number(i.es_solucion) === 1 ? 'is-solution' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:var(--font-size-xs);color:var(--color-text-muted);">
              <span><strong>${escapeHTML(i.encargado_nombre)}</strong> · <span style="text-transform:capitalize;">${escapeHTML(i.tipo)}</span></span>
              <span>${escapeHTML(new Date(i.fecha_intervencion).toLocaleString('es-ES'))}</span>
            </div>
            ${Number(i.es_solucion) === 1 ? '<div style="margin-top:4px;"><span class="badge badge-resuelto">Solución definitiva</span></div>' : ''}
            <p style="margin-top:6px;font-size:var(--font-size-sm);white-space:pre-wrap;">${escapeHTML(i.descripcion)}</p>
          </div>
        `,
        )
        .join('')
      : '<p style="font-size:var(--font-size-xs);color:var(--color-text-muted);">Sin intervenciones registradas aún.</p>';

    const comentariosHtml = comentarios.length
      ? comentarios
        .map(
          (c) => `
          <div class="comment-item">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:var(--font-size-xs);color:var(--color-text-muted);">
              <div style="display:flex;align-items:center;gap:6px;">
                ${renderAvatar(c.usuario_nombre, 'xs')}
                <strong style="color:var(--color-text-main);">${escapeHTML(c.usuario_nombre)}</strong>
                ${renderRolBadge(c.usuario_rol)}
              </div>
              <span>${escapeHTML(formatRelativeTime(c.fecha_creacion))}</span>
            </div>
            <p style="margin-top:6px;font-size:var(--font-size-sm);white-space:pre-wrap;">${escapeHTML(c.comentario)}</p>
          </div>
        `,
        )
        .join('')
      : '<p style="font-size:var(--font-size-xs);color:var(--color-text-muted);">No hay comentarios todavía.</p>';

    const historialHtml = historial
      .map(
        (h) => `
        <div class="timeline-item">
          <div class="timeline-dot"></div>
          <div style="font-size:var(--font-size-2xs);color:var(--color-text-muted);">
            ${escapeHTML(new Date(h.fecha_cambio).toLocaleString('es-ES'))} · <strong>${escapeHTML(h.usuario_nombre)}</strong>
          </div>
          <div style="font-size:var(--font-size-xs);color:var(--color-text-main);margin-top:2px;">
            ${escapeHTML(h.observacion || `Cambio a ${h.estado_nuevo_nombre}`)}
          </div>
        </div>
      `,
      )
      .join('');

    const canComment = Number(ticket.es_final) !== 1 || rol === 'admin';

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-box modal-wide" role="dialog" aria-modal="true">
          <div class="modal-header">
            <div style="min-width:0;">
              <div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px;">
                <span class="ticket-code">${escapeHTML(formatShortCode(ticket.id_ticket))}</span>
                ${renderEstadoBadge(ticket.estado_codigo, ticket.estado_nombre)}
                ${renderPrioritySignal(ticket.prioridad, true)}
                ${renderCategoryChip(ticket.id_categoria, ticket.categoria_nombre)}
              </div>
              <h3 style="font-size:var(--font-size-lg);line-height:1.3;">${escapeHTML(ticket.titulo)}</h3>
            </div>
             <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
              <a
                href="/api/v1/tickets/${escapeHTML(ticket.id_ticket)}/pdf"
                target="_blank"
                rel="noopener"
                class="btn btn-secondary btn-sm"
                title="Descargar historial en PDF"
              >
                Descargar PDF
              </a>
              <button type="button" class="btn btn-ghost btn-icon-sm" id="btn-cerrar-modal" aria-label="Cerrar">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
              </button>
            </div>
          </div>

          <div class="modal-body">
            <div id="modal-feedback"></div>

            <div class="lifecycle-stepper">${stepperHtml}</div>

            <div class="detail-grid">
              <div>
                <div class="detail-section">
                  <div class="detail-section-title">Descripción del incidente</div>
                  <div class="detail-description-box">${escapeHTML(ticket.descripcion)}</div>
                </div>

                ${ticket.multimedia_url
        ? `
                  <div class="detail-section">
                    <div class="detail-section-title">Evidencia adjunta</div>
                    <a href="${escapeHTML(ticket.multimedia_url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;">
                      <img
                        src="${escapeHTML(ticket.multimedia_url)}"
                        alt="Adjunto del ticket"
                        style="max-width:100%;max-height:280px;border-radius:var(--radius-md);border:1px solid var(--color-border-subtle);object-fit:contain;"
                      >
                    </a>
                  </div>
                `
        : ''
      }

                ${adminPanelHtml}
                ${agentePanelHtml}

                <div class="detail-section">
                  <div class="detail-section-title">Intervenciones técnicas (${intervenciones.length})</div>
                  ${intervencionesHtml}
                </div>

                <div class="detail-section">
                  <div class="detail-section-title">Comentarios (${comentarios.length})</div>
                  <div style="margin-bottom:var(--space-3);">${comentariosHtml}</div>
                  ${canComment
        ? `
                    <form id="form-comentario">
                      <div class="form-group" style="margin-bottom:var(--space-2);">
                        <textarea id="comentario-texto" class="form-textarea" style="min-height:76px;" required placeholder="Escribe una actualización o pregunta..."></textarea>
                      </div>
                      <button type="submit" class="btn btn-secondary btn-sm">Publicar comentario</button>
                    </form>
                  `
        : '<p style="font-size:var(--font-size-xs);color:var(--color-text-muted);">El ticket está resuelto y cerrado para nuevos comentarios.</p>'
      }
                </div>
              </div>

              <div>
                <div class="detail-props-card detail-section">
                  <div class="detail-section-title" style="margin-bottom:10px;">Propiedades</div>
                  <div class="prop-row">
                    <span class="prop-label">Estado</span>
                    <span class="prop-value">${renderEstadoBadge(ticket.estado_codigo, ticket.estado_nombre)}</span>
                  </div>
                  <div class="prop-row">
                    <span class="prop-label">Prioridad</span>
                    <span class="prop-value">${renderPrioritySignal(ticket.prioridad, true)}</span>
                  </div>
                  <div class="prop-row">
                    <span class="prop-label">Categoría</span>
                    <span class="prop-value">${escapeHTML(ticket.categoria_nombre)}</span>
                  </div>
                  <div class="prop-row">
                    <span class="prop-label">Solicitante</span>
                    <span class="prop-value">${renderAvatar(ticket.solicitante_nombre, 'xs')}<span>${escapeHTML(ticket.solicitante_nombre)}</span></span>
                  </div>
                  <div class="prop-row">
                    <span class="prop-label">Agente</span>
                    <span class="prop-value">${ticket.encargado_nombre ? `${renderAvatar(ticket.encargado_nombre, 'xs')}<span>${escapeHTML(ticket.encargado_nombre)}</span>` : '<span style="color:var(--color-text-subtle);font-weight:400;">Sin asignar</span>'}</span>
                  </div>
                  <div class="prop-row">
                    <span class="prop-label">Creado</span>
                    <span class="prop-value">${escapeHTML(new Date(ticket.fecha_creacion).toLocaleDateString('es-ES'))}</span>
                  </div>
                  <div class="prop-row">
                    <span class="prop-label">UUID</span>
                    <span class="prop-value mono" style="font-size:10px;font-weight:400;color:var(--color-text-muted);">${escapeHTML(ticket.id_ticket.slice(0, 18))}...</span>
                  </div>
                </div>

                <div class="detail-props-card">
                  <div class="detail-section-title" style="margin-bottom:10px;">Bitácora de auditoría</div>
                  <div class="timeline">${historialHtml}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    bindModalCloseHandlers();

    // Sync tipo solución <-> checkbox
    const tipoSel = document.getElementById('intervencion-tipo');
    const solChk = document.getElementById('intervencion-solucion');
    tipoSel?.addEventListener('change', () => {
      if (solChk && tipoSel.value === 'solucion') solChk.checked = true;
    });
    solChk?.addEventListener('change', () => {
      if (tipoSel && solChk.checked) tipoSel.value = 'solucion';
    });

    // Asignar agente (Admin)
    document.getElementById('form-asignar-agente')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const idAgente = document.getElementById('select-agente').value;
      try {
        await api.post(`/api/v1/tickets/${idTicket}/asignar`, { id_agente: idAgente });
        showToast('Agente asignado exitosamente.', 'success');
        await refreshTicketsIfActive();
        showDetalleTicketModal(idTicket);
      } catch (err) {
        document.getElementById('modal-feedback').innerHTML = renderAlert(err.message);
      }
    });

    // Cambiar estado (Admin)
    document.getElementById('form-cambiar-estado')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nuevoEstado = document.getElementById('select-estado').value;
      try {
        await api.post(`/api/v1/tickets/${idTicket}/estado`, { estado: nuevoEstado });
        showToast('Estado actualizado.', 'success');
        await refreshTicketsIfActive();
        showDetalleTicketModal(idTicket);
      } catch (err) {
        document.getElementById('modal-feedback').innerHTML = renderAlert(err.message);
      }
    });

    // Registrar intervención (Agente)
    document.getElementById('form-intervencion')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const tipo = document.getElementById('intervencion-tipo').value;
      const descripcion = document.getElementById('intervencion-desc').value;
      const es_solucion = document.getElementById('intervencion-solucion').checked || tipo === 'solucion';

      try {
        await api.post(`/api/v1/tickets/${idTicket}/intervenciones`, { tipo, descripcion, es_solucion });
        showToast(es_solucion ? 'Ticket resuelto con solución técnica.' : 'Intervención registrada.', 'success');
        await refreshTicketsIfActive();
        showDetalleTicketModal(idTicket);
      } catch (err) {
        document.getElementById('modal-feedback').innerHTML = renderAlert(err.message);
      }
    });

    // Publicar comentario
    document.getElementById('form-comentario')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const comentario = document.getElementById('comentario-texto').value;
      try {
        await api.post(`/api/v1/tickets/${idTicket}/comentarios`, { comentario });
        showToast('Comentario publicado.', 'success');
        showDetalleTicketModal(idTicket);
      } catch (err) {
        document.getElementById('modal-feedback').innerHTML = renderAlert(err.message);
      }
    });
  } catch (err) {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-box">
          <div class="modal-body">${renderAlert(err.message)}</div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" id="btn-cerrar-modal">Cerrar</button>
          </div>
        </div>
      </div>
    `;
    bindModalCloseHandlers();
  }
}

async function refreshTicketsIfActive() {
  await fetchTickets();
  renderSidebarDynamicSections();
  if (state.currentView === 'tickets') {
    renderTicketsContent(document.getElementById('view-container'));
  }
}

// ====================================================
// VISTA: DASHBOARD / MÉTRICAS (Admin)
// ====================================================
async function renderDashboardView(container) {
  container.innerHTML = renderLoadingSpinner('Calculando métricas del sistema...');

  try {
    const res = await api.get('/api/v1/dashboard/metrics');
    const m = res.data;
    const total = Number(m.total_tickets) || 0;
    const resueltos = Number((m.por_estado || []).find((e) => e.codigo === 'resuelto')?.total || 0);
    const tasaResolucion = total > 0 ? Math.round((resueltos / total) * 100) : 0;

    const statusColors = {
      abierto: 'var(--status-abierto)',
      asignado: 'var(--status-asignado)',
      en_proceso: 'var(--status-en-proceso)',
      resuelto: 'var(--status-resuelto)',
    };

    const estadosHtml = (m.por_estado || [])
      .map((e) => {
        const count = Number(e.total) || 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        const color = statusColors[e.codigo] || 'var(--color-ink)';
        return `
          <div class="metric-bar-row">
            <div class="metric-bar-header">
              <span>${renderEstadoBadge(e.codigo, e.nombre)}</span>
              <span class="tabular" style="font-weight:600;">${count} <span style="color:var(--color-text-muted);font-weight:400;">(${pct}%)</span></span>
            </div>
            <div class="metric-track">
              <div class="metric-fill" style="width:${pct}%;background:${color};"></div>
            </div>
          </div>
        `;
      })
      .join('');

    const prioColors = {
      baja: 'var(--prio-baja)',
      media: 'var(--prio-media)',
      alta: 'var(--prio-alta)',
      critica: 'var(--prio-critica)',
    };

    const prioHtml = (m.por_prioridad || []).length
      ? m.por_prioridad
        .map((p) => {
          const count = Number(p.total) || 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return `
              <div class="metric-bar-row">
                <div class="metric-bar-header">
                  <span>${renderPrioritySignal(p.prioridad, true)}</span>
                  <span class="tabular" style="font-weight:600;">${count} <span style="color:var(--color-text-muted);font-weight:400;">(${pct}%)</span></span>
                </div>
                <div class="metric-track">
                  <div class="metric-fill" style="width:${pct}%;background:${prioColors[p.prioridad] || 'var(--color-ink)'};"></div>
                </div>
              </div>
            `;
        })
        .join('')
      : '<p style="font-size:var(--font-size-xs);color:var(--color-text-muted);">Sin datos de prioridad.</p>';

    const catHtml = (m.por_categoria || [])
      .map((c) => {
        const count = Number(c.total) || 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return `
          <div class="metric-bar-row">
            <div class="metric-bar-header">
              <span style="display:inline-flex;align-items:center;gap:6px;font-weight:500;">
                ${renderCategoryIcon(c.nombre)}
                ${escapeHTML(c.nombre)}
              </span>
              <span class="tabular" style="font-weight:600;">${count} <span style="color:var(--color-text-muted);font-weight:400;">(${pct}%)</span></span>
            </div>
            <div class="metric-track">
              <div class="metric-fill" style="width:${pct}%;"></div>
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span>Tickets Totales</span>
            <span class="kpi-icon-box"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/></svg></span>
          </div>
          <div class="kpi-num">${total}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span>Tasa de Resolución</span>
            <span class="kpi-icon-box"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></span>
          </div>
          <div class="kpi-num">${tasaResolucion}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span>Usuarios Activos</span>
            <span class="kpi-icon-box"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></span>
          </div>
          <div class="kpi-num">${Number(m.usuarios_activos) || 0}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span>Invitaciones Pendientes</span>
            <span class="kpi-icon-box"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg></span>
          </div>
          <div class="kpi-num">${Number(m.invitaciones_pendientes) || 0}</div>
        </div>
      </div>

      <div class="metrics-grid">
        <div class="card">
          <h3 style="font-size:var(--font-size-md);margin-bottom:var(--space-3);">Distribución por Estado</h3>
          ${estadosHtml}
        </div>
        <div class="card">
          <h3 style="font-size:var(--font-size-md);margin-bottom:var(--space-3);">Distribución por Prioridad</h3>
          ${prioHtml}
        </div>
        <div class="card">
          <h3 style="font-size:var(--font-size-md);margin-bottom:var(--space-3);">Demanda por Categoría</h3>
          ${catHtml}
        </div>
      </div>
    `;
  } catch (err) {
    container.innerHTML = renderAlert(err.message);
  }
}

// ====================================================
// VISTA: INVITACIONES (Admin)
// ====================================================
async function renderInvitacionesView(container) {
  container.innerHTML = `
    <div class="card" style="margin-bottom:var(--space-5);">
      <h3 style="font-size:var(--font-size-md);margin-bottom:4px;">Emitir Invitación de Acceso</h3>
      <p style="font-size:var(--font-size-xs);color:var(--color-text-muted);margin-bottom:var(--space-4);">
        Solo los correos invitados pueden registrarse mediante Google OpenID Connect (RN-01).
      </p>
      <div id="invitacion-feedback"></div>
      <form id="form-crear-invitacion" class="inline-admin-form">
        <div>
          <label class="form-label" for="inv-email">Correo institucional</label>
          <input type="email" id="inv-email" class="form-input" required placeholder="usuario@empresa.com">
        </div>
        <div>
          <label class="form-label" for="inv-rol">Rol asignado</label>
          <select id="inv-rol" class="form-select">
            <option value="solicitante">Solicitante</option>
            <option value="agente">Agente</option>
            <option value="admin">Administrador</option>
          </select>
        </div>
        <button type="submit" class="btn btn-primary" style="height:36px;">Emitir enlace</button>
      </form>
      <div id="invitacion-enlace-box" style="margin-top:var(--space-3);"></div>
    </div>

    <div id="invitaciones-list-container">${renderLoadingSpinner('Cargando invitaciones...')}</div>
  `;

  document.getElementById('form-crear-invitacion')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('inv-email').value;
    const rol = document.getElementById('inv-rol').value;
    const feedback = document.getElementById('invitacion-feedback');
    const enlaceBox = document.getElementById('invitacion-enlace-box');

    try {
      const res = await api.post('/api/v1/invitaciones', { email, rol });
      feedback.innerHTML = '';
      const link = res.data.enlace_invitacion;
      enlaceBox.innerHTML = `
        <div class="alert alert-success" style="flex-direction:column;align-items:stretch;gap:8px;margin-bottom:0;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong>Enlace de invitación generado</strong>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-invite">Copiar enlace</button>
          </div>
          <input type="text" readonly value="${escapeHTML(link)}" class="form-input mono" style="font-size:12px;background:var(--color-bg-surface);" id="invite-link-input">
          <small style="color:var(--color-text-secondary);">Expira: ${escapeHTML(res.data.fecha_expiracion)}</small>
        </div>
      `;

      document.getElementById('invite-link-input')?.addEventListener('click', (ev) => ev.target.select());
      document.getElementById('btn-copy-invite')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(link);
          showToast('Enlace copiado al portapapeles.', 'success');
        } catch {
          showToast('Selecciona y copia el enlace manualmente.');
        }
      });

      document.getElementById('inv-email').value = '';
      showToast('Invitación emitida.', 'success');
      loadInvitacionesTable();
    } catch (err) {
      feedback.innerHTML = renderAlert(err.message);
    }
  });

  loadInvitacionesTable();
}

async function loadInvitacionesTable() {
  const container = document.getElementById('invitaciones-list-container');
  if (!container) return;

  try {
    const res = await api.get('/api/v1/invitaciones');
    const invs = res.data || [];

    if (!invs.length) {
      container.innerHTML = `<div class="empty-state"><p>No hay invitaciones emitidas.</p></div>`;
      return;
    }

    const badgeEstado = (est) => {
      const cls = est === 'pendiente' ? 'asignado' : est === 'utilizada' ? 'resuelto' : 'abierto';
      return `<span class="badge badge-${cls}" style="text-transform:capitalize;">${escapeHTML(est)}</span>`;
    };

    const rows = invs
      .map(
        (i) => `
      <tr>
        <td><strong>${escapeHTML(i.email)}</strong></td>
        <td>${renderRolBadge(i.rol)}</td>
        <td>${badgeEstado(i.estado_invitacion)}</td>
        <td style="font-size:var(--font-size-xs);color:var(--color-text-muted);">${escapeHTML(new Date(i.fecha_expiracion).toLocaleString('es-ES'))}</td>
        <td style="font-size:var(--font-size-xs);">${escapeHTML(i.admin_creador)}</td>
        <td>
          ${i.estado_invitacion === 'pendiente'
            ? `<button class="btn btn-danger-outline btn-sm btn-revocar-inv" data-id="${escapeHTML(i.id_invitacion)}" data-email="${escapeHTML(i.email)}" type="button">Revocar</button>`
            : '<span style="color:var(--color-text-subtle);font-size:var(--font-size-xs);">—</span>'
          }
        </td>
      </tr>
    `,
      )
      .join('');

    const mobileCards = invs
      .map(
        (i) => `
      <div class="mobile-record-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="font-size:var(--font-size-sm);word-break:break-all;">${escapeHTML(i.email)}</strong>
          ${badgeEstado(i.estado_invitacion)}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:var(--font-size-xs);color:var(--color-text-muted);">
          <span>Rol: ${renderRolBadge(i.rol)}</span>
          <span>Expira: ${escapeHTML(new Date(i.fecha_expiracion).toLocaleDateString('es-ES'))}</span>
        </div>
        ${i.estado_invitacion === 'pendiente'
            ? `<button class="btn btn-danger-outline btn-sm btn-revocar-inv" data-id="${escapeHTML(i.id_invitacion)}" data-email="${escapeHTML(i.email)}" type="button">Revocar invitación</button>`
            : ''
          }
      </div>
    `,
      )
      .join('');

    container.innerHTML = `
      <div class="table-container desktop-table">
        <table>
          <thead><tr><th>Correo</th><th>Rol</th><th>Estado</th><th>Expiración</th><th>Emitida por</th><th>Acción</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="mobile-cards-list">${mobileCards}</div>
    `;

    container.querySelectorAll('.btn-revocar-inv').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await showConfirmModal({
          title: 'Revocar invitación',
          message: `¿Deseas revocar la invitación pendiente para ${btn.dataset.email}? El enlace dejará de ser válido.`,
          confirmText: 'Revocar',
          danger: true,
        });
        if (!ok) return;

        try {
          await api.delete(`/api/v1/invitaciones/${btn.dataset.id}`);
          showToast('Invitación revocada.', 'success');
          loadInvitacionesTable();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    container.innerHTML = renderAlert(err.message);
  }
}

// ====================================================
// VISTA: USUARIOS (Admin)
// ====================================================
async function renderUsuariosView(container) {
  container.innerHTML = renderLoadingSpinner('Cargando cuentas de usuario...');

  try {
    const res = await api.get('/api/v1/usuarios');
    const users = res.data || [];

    if (!users.length) {
      container.innerHTML = `<div class="empty-state"><p>No hay usuarios registrados.</p></div>`;
      return;
    }

    const rows = users
      .map(
        (u) => `
      <tr>
        <td class="mono" style="color:var(--color-text-muted);">#${escapeHTML(u.id_usuario)}</td>
        <td>
          <div style="display:flex;align-items:center;gap:8px;">
            ${renderAvatar(u.nombre, 'sm')}
            <div>
              <div style="font-weight:600;">${escapeHTML(u.nombre)}</div>
              <div style="font-size:var(--font-size-xs);color:var(--color-text-muted);">${escapeHTML(u.email)}</div>
            </div>
          </div>
        </td>
        <td>${renderRolBadge(u.rol)}</td>
        <td>
          <span class="badge ${u.estado_cuenta === 'activo' ? 'badge-activo' : 'badge-inactivo'}" style="text-transform:capitalize;">
            ${escapeHTML(u.estado_cuenta)}
          </span>
        </td>
        <td style="font-size:var(--font-size-xs);color:var(--color-text-muted);">${escapeHTML(new Date(u.fecha_registro).toLocaleDateString('es-ES'))}</td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-secondary btn-sm btn-edit-user" data-id="${escapeHTML(u.id_usuario)}" type="button">Editar</button>
            ${Number(u.id_usuario) !== Number(state.currentUser.id_usuario)
            ? `<button class="btn btn-ghost btn-sm btn-toggle-estado" data-id="${escapeHTML(u.id_usuario)}" data-estado="${escapeHTML(u.estado_cuenta)}" type="button">${u.estado_cuenta === 'activo' ? 'Desactivar' : 'Activar'}</button>`
            : '<span style="font-size:var(--font-size-xs);color:var(--color-text-subtle);align-self:center;">(Tú)</span>'
          }
          </div>
        </td>
      </tr>
    `,
      )
      .join('');

    const mobileCards = users
      .map(
        (u) => `
      <div class="mobile-record-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            ${renderAvatar(u.nombre, 'sm')}
            <div style="min-width:0;">
              <div style="font-weight:600;font-size:var(--font-size-sm);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(u.nombre)}</div>
              <div style="font-size:var(--font-size-xs);color:var(--color-text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(u.email)}</div>
            </div>
          </div>
          <span class="badge ${u.estado_cuenta === 'activo' ? 'badge-activo' : 'badge-inactivo'}" style="text-transform:capitalize;">${escapeHTML(u.estado_cuenta)}</span>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid var(--color-border-subtle);">
          ${renderRolBadge(u.rol)}
          <div style="display:flex;gap:6px;">
            <button class="btn btn-secondary btn-sm btn-edit-user" data-id="${escapeHTML(u.id_usuario)}" type="button">Editar</button>
            ${Number(u.id_usuario) !== Number(state.currentUser.id_usuario)
            ? `<button class="btn btn-ghost btn-sm btn-toggle-estado" data-id="${escapeHTML(u.id_usuario)}" data-estado="${escapeHTML(u.estado_cuenta)}" type="button">${u.estado_cuenta === 'activo' ? 'Desactivar' : 'Activar'}</button>`
            : ''
          }
          </div>
        </div>
      </div>
    `,
      )
      .join('');

    container.innerHTML = `
      <div class="table-container desktop-table">
        <table>
          <thead><tr><th>ID</th><th>Usuario</th><th>Rol</th><th>Estado</th><th>Registro</th><th>Acciones</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="mobile-cards-list">${mobileCards}</div>
    `;

    container.querySelectorAll('.btn-edit-user').forEach((btn) => {
      btn.addEventListener('click', () => {
        const userObj = users.find((u) => String(u.id_usuario) === String(btn.dataset.id));
        if (userObj) showEditarUsuarioModal(userObj, container);
      });
    });

    container.querySelectorAll('.btn-toggle-estado').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const nuevoEstado = btn.dataset.estado === 'activo' ? 'inactivo' : 'activo';
        try {
          await api.put(`/api/v1/usuarios/${id}`, { estado_cuenta: nuevoEstado });
          showToast(`Cuenta actualizada a ${nuevoEstado}.`, 'success');
          await loadBaseData();
          renderSidebarDynamicSections();
          renderUsuariosView(container);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    container.innerHTML = renderAlert(err.message);
  }
}

function showEditarUsuarioModal(usuario, parentContainer) {
  const modalRoot = document.getElementById('modal-root');
  const isSelf = Number(usuario.id_usuario) === Number(state.currentUser.id_usuario);

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-box" style="max-width:460px;">
        <div class="modal-header">
          <div>
            <h3 style="font-size:var(--font-size-md);">Editar Usuario</h3>
            <p style="font-size:var(--font-size-xs);color:var(--color-text-muted);">${escapeHTML(usuario.email)}</p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" id="btn-cerrar-modal" aria-label="Cerrar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
        </div>

        <form id="form-edit-user">
          <div class="modal-body">
            <div id="modal-feedback"></div>
            <div class="form-group">
              <label class="form-label" for="edit-user-name">Nombre completo</label>
              <input type="text" id="edit-user-name" class="form-input" required value="${escapeHTML(usuario.nombre)}">
            </div>
            <div class="form-grid-2">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" for="edit-user-rol">Rol RBAC</label>
                <select id="edit-user-rol" class="form-select" ${isSelf ? 'disabled' : ''}>
                  <option value="admin" ${usuario.rol === 'admin' ? 'selected' : ''}>Administrador</option>
                  <option value="agente" ${usuario.rol === 'agente' ? 'selected' : ''}>Agente</option>
                  <option value="solicitante" ${usuario.rol === 'solicitante' ? 'selected' : ''}>Solicitante</option>
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" for="edit-user-estado">Estado</label>
                <select id="edit-user-estado" class="form-select" ${isSelf ? 'disabled' : ''}>
                  <option value="activo" ${usuario.estado_cuenta === 'activo' ? 'selected' : ''}>Activo</option>
                  <option value="inactivo" ${usuario.estado_cuenta === 'inactivo' ? 'selected' : ''}>Inactivo</option>
                </select>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" id="btn-cancel-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar cambios</button>
          </div>
        </form>
      </div>
    </div>
  `;

  bindModalCloseHandlers();

  document.getElementById('form-edit-user')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      nombre: document.getElementById('edit-user-name').value,
      rol: document.getElementById('edit-user-rol').value,
      estado_cuenta: document.getElementById('edit-user-estado').value,
    };
    try {
      await api.put(`/api/v1/usuarios/${usuario.id_usuario}`, payload);
      closeModal();
      showToast('Usuario actualizado.', 'success');
      await loadBaseData();
      renderSidebarDynamicSections();
      renderUsuariosView(parentContainer);
    } catch (err) {
      document.getElementById('modal-feedback').innerHTML = renderAlert(err.message);
    }
  });
}

// ====================================================
// VISTA: CATEGORÍAS (Admin)
// ====================================================
async function renderCategoriasView(container) {
  container.innerHTML = `
    <div class="card" style="margin-bottom:var(--space-5);">
      <h3 style="font-size:var(--font-size-md);margin-bottom:4px;">Crear Categoría / Cola</h3>
      <p style="font-size:var(--font-size-xs);color:var(--color-text-muted);margin-bottom:var(--space-4);">
        Las categorías activas aparecen como colas en la barra lateral y al registrar nuevos tickets.
      </p>
      <div id="cat-feedback"></div>
      <form id="form-crear-cat" class="inline-cat-form">
        <div>
          <label class="form-label" for="cat-nombre">Nombre</label>
          <input type="text" id="cat-nombre" class="form-input" required placeholder="Ej. Base de Datos">
        </div>
        <div>
          <label class="form-label" for="cat-desc">Descripción</label>
          <input type="text" id="cat-desc" class="form-input" placeholder="Alcance breve de la categoría...">
        </div>
        <button type="submit" class="btn btn-primary" style="height:36px;">Crear</button>
      </form>
    </div>

    <div id="categorias-table-container">${renderLoadingSpinner('Cargando categorías...')}</div>
  `;

  document.getElementById('form-crear-cat')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = document.getElementById('cat-nombre').value;
    const descripcion = document.getElementById('cat-desc').value;

    try {
      await api.post('/api/v1/categorias', { nombre, descripcion });
      document.getElementById('cat-nombre').value = '';
      document.getElementById('cat-desc').value = '';
      document.getElementById('cat-feedback').innerHTML = '';
      showToast('Categoría creada.', 'success');
      await loadBaseData();
      renderSidebarDynamicSections();
      loadCategoriasTable();
    } catch (err) {
      document.getElementById('cat-feedback').innerHTML = renderAlert(err.message);
    }
  });

  loadCategoriasTable();
}

async function loadCategoriasTable() {
  const container = document.getElementById('categorias-table-container');
  if (!container) return;

  try {
    const res = await api.get('/api/v1/categorias');
    const cats = res.data || [];

    if (!cats.length) {
      container.innerHTML = `<div class="empty-state"><p>No hay categorías registradas.</p></div>`;
      return;
    }

    const rows = cats
      .map(
        (c) => `
      <tr>
        <td class="mono" style="color:var(--color-text-muted);">#${escapeHTML(c.id_categoria)}</td>
        <td>${renderCategoryChip(c.id_categoria, c.nombre)}</td>
        <td style="font-size:var(--font-size-xs);color:var(--color-text-secondary);">${escapeHTML(c.descripcion || '—')}</td>
        <td>
          <span class="badge ${Number(c.estado) === 1 ? 'badge-activo' : 'badge-inactivo'}">
            ${Number(c.estado) === 1 ? 'Activa' : 'Inactiva'}
          </span>
        </td>
        <td>
          <button class="btn btn-secondary btn-sm btn-toggle-cat" data-id="${escapeHTML(c.id_categoria)}" data-estado="${escapeHTML(c.estado)}" type="button">
            ${Number(c.estado) === 1 ? 'Deshabilitar' : 'Habilitar'}
          </button>
        </td>
      </tr>
    `,
      )
      .join('');

    const mobileCards = cats
      .map(
        (c) => `
      <div class="mobile-record-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          ${renderCategoryChip(c.id_categoria, c.nombre)}
          <span class="badge ${Number(c.estado) === 1 ? 'badge-activo' : 'badge-inactivo'}">${Number(c.estado) === 1 ? 'Activa' : 'Inactiva'}</span>
        </div>
        <p style="font-size:var(--font-size-xs);color:var(--color-text-secondary);">${escapeHTML(c.descripcion || 'Sin descripción')}</p>
        <div style="display:flex;justify-content:flex-end;">
          <button class="btn btn-secondary btn-sm btn-toggle-cat" data-id="${escapeHTML(c.id_categoria)}" data-estado="${escapeHTML(c.estado)}" type="button">
            ${Number(c.estado) === 1 ? 'Deshabilitar' : 'Habilitar'}
          </button>
        </div>
      </div>
    `,
      )
      .join('');

    container.innerHTML = `
      <div class="table-container desktop-table">
        <table>
          <thead><tr><th>ID</th><th>Categoría</th><th>Descripción</th><th>Estado</th><th>Acción</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="mobile-cards-list">${mobileCards}</div>
    `;

    container.querySelectorAll('.btn-toggle-cat').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const nuevoEstado = Number(btn.dataset.estado) === 1 ? 0 : 1;
        try {
          await api.put(`/api/v1/categorias/${id}`, { estado: nuevoEstado });
          showToast(nuevoEstado === 1 ? 'Categoría habilitada.' : 'Categoría deshabilitada.', 'success');
          await loadBaseData();
          renderSidebarDynamicSections();
          loadCategoriasTable();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    container.innerHTML = renderAlert(err.message);
  }
}

// ====================================================
// UTILIDADES MODALES
// ====================================================
function bindModalCloseHandlers() {
  document.getElementById('btn-cerrar-modal')?.addEventListener('click', closeModal);
  document.getElementById('btn-cancel-modal')?.addEventListener('click', closeModal);
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });
}

function closeModal() {
  const modalRoot = document.getElementById('modal-root');
  if (modalRoot) modalRoot.innerHTML = '';
}
