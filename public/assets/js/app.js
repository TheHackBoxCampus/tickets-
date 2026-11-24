/**
 * app.js — Controlador principal del panel SPA HelpDesk
 */
import { api } from "./api.js";
import { checkSession, logout } from "./auth.js";
import {
  escapeHTML,
  renderEstadoBadge,
  renderRolBadge,
  renderLoadingSpinner,
  renderAlert,
} from "./components.js";

let currentUser = null;
let currentView = "tickets";
let cachedCategorias = [];
let cachedAgentes = [];

// Inicialización
document.addEventListener("DOMContentLoaded", async () => {
  currentUser = await checkSession();
  if (!currentUser) {
    window.location.href = "/index.html";
    return;
  }

  // Configurar encabezado
  const nameEl = document.getElementById("header-user-name");
  const rolEl = document.getElementById("header-user-rol");
  const logoutBtn = document.getElementById("btn-logout");

  if (nameEl) nameEl.textContent = currentUser.nombre;
  if (rolEl) rolEl.innerHTML = renderRolBadge(currentUser.rol);
  if (logoutBtn) logoutBtn.addEventListener("click", () => logout());

  // Habilitar pestañas de admin si corresponde
  if (currentUser.rol === "admin") {
    document
      .querySelectorAll(
        "#nav-dashboard, #nav-invitaciones, #nav-usuarios, #nav-categorias",
      )
      .forEach((el) => {
        el.style.display = "flex";
      });
  }

  // Navegación de pestañas
  document.querySelectorAll("#sidebar-nav .nav-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      document
        .querySelectorAll("#sidebar-nav .nav-link")
        .forEach((l) => l.classList.remove("active"));
      link.classList.add("active");
      currentView = link.dataset.view;
      renderCurrentView();
    });
  });

  // Cargar datos base
  await loadBaseData();
  renderCurrentView();
});

async function loadBaseData() {
  try {
    const resCat = await api.get("/api/v1/categorias");
    if (resCat.data) cachedCategorias = resCat.data;
  } catch {}

  if (["admin", "agente"].includes(currentUser.rol)) {
    try {
      const resAge = await api.get("/api/v1/usuarios/agentes");
      if (resAge.data) cachedAgentes = resAge.data;
    } catch {}
  }
}

function renderCurrentView() {
  const container = document.getElementById("view-container");
  if (!container) return;

  switch (currentView) {
    case "tickets":
      renderTicketsView(container);
      break;
    case "dashboard":
      renderDashboardView(container);
      break;
    case "invitaciones":
      renderInvitacionesView(container);
      break;
    case "usuarios":
      renderUsuariosView(container);
      break;
    case "categorias":
      renderCategoriasView(container);
      break;
    default:
      renderTicketsView(container);
  }
}

// ----------------------------------------------------
// VISTA: TICKETS
// ----------------------------------------------------
async function renderTicketsView(container) {
  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:var(--space-4);">
      <h2>Gestión de Tickets</h2>
      <button id="btn-nuevo-ticket" class="btn btn-primary">+ Nuevo Ticket</button>
    </div>
    <div id="tickets-table-container">${renderLoadingSpinner("Cargando tickets...")}</div>
  `;

  document
    .getElementById("btn-nuevo-ticket")
    ?.addEventListener("click", () => showNuevoTicketModal());

  try {
    const res = await api.get("/api/v1/tickets");
    const tickets = res.data || [];
    const tableContainer = document.getElementById("tickets-table-container");

    if (!tickets.length) {
      tableContainer.innerHTML = `
        <div class="card" style="text-align:center; padding:3rem; color:var(--color-text-muted);">
          <p>No hay tickets registrados en esta vista.</p>
        </div>
      `;
      return;
    }

    let rowsHtml = "";
    for (const t of tickets) {
      rowsHtml += `
        <tr>
          <td style="font-family:monospace; font-size:var(--font-size-xs);">${escapeHTML(t.id_ticket.substring(0, 8))}...</td>
          <td><strong>${escapeHTML(t.titulo)}</strong></td>
          <td>${escapeHTML(t.categoria_nombre)}</td>
          <td><span style="text-transform:capitalize;">${escapeHTML(t.prioridad)}</span></td>
          <td>${renderEstadoBadge(t.estado_codigo, t.estado_nombre)}</td>
          <td>${escapeHTML(t.solicitante_nombre)}</td>
          <td>${t.encargado_nombre ? escapeHTML(t.encargado_nombre) : '<em style="color:var(--color-text-muted);">Sin asignar</em>'}</td>
          <td>${new Date(t.fecha_creacion).toLocaleDateString()}</td>
          <td>
            <button class="btn btn-secondary btn-sm btn-ver-detalle" data-id="${escapeHTML(t.id_ticket)}">
              Ver Detalle
            </button>
          </td>
        </tr>
      `;
    }

    tableContainer.innerHTML = `
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Título</th>
              <th>Categoría</th>
              <th>Prioridad</th>
              <th>Estado</th>
              <th>Solicitante</th>
              <th>Encargado</th>
              <th>Fecha</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    tableContainer.querySelectorAll(".btn-ver-detalle").forEach((btn) => {
      btn.addEventListener("click", () =>
        showDetalleTicketModal(btn.dataset.id),
      );
    });
  } catch (err) {
    document.getElementById("tickets-table-container").innerHTML = renderAlert(
      err.message,
    );
  }
}

// ----------------------------------------------------
// MODAL: NUEVO TICKET
// ----------------------------------------------------
function showNuevoTicketModal() {
  const modalRoot = document.getElementById("modal-root");
  let catOptions = cachedCategorias
    .map(
      (c) =>
        `<option value="${c.id_categoria}">${escapeHTML(c.nombre)}</option>`,
    )
    .join("");

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-box">
        <h3>Registrar Nuevo Ticket</h3>
        <div id="modal-feedback"></div>
        <form id="form-nuevo-ticket">
          <div class="form-group">
            <label class="form-label" for="ticket-titulo">Título del incidente</label>
            <input type="text" id="ticket-titulo" class="form-input" required placeholder="Ej. Pantalla no enciende">
          </div>
          <div class="form-group">
            <label class="form-label" for="ticket-cat">Categoría</label>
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
          <div class="form-group">
            <label class="form-label" for="ticket-desc">Descripción detallada</label>
            <textarea id="ticket-desc" class="form-textarea" required placeholder="Indica qué ocurrió, mensajes de error y pasos realizados..."></textarea>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:var(--space-2); margin-top:var(--space-4);">
            <button type="button" class="btn btn-secondary" id="btn-cerrar-modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Registrar Ticket</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document
    .getElementById("btn-cerrar-modal")
    ?.addEventListener("click", closeModal);

  document
    .getElementById("form-nuevo-ticket")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const titulo = document.getElementById("ticket-titulo").value;
      const id_categoria = document.getElementById("ticket-cat").value;
      const prioridad = document.getElementById("ticket-prio").value;
      const descripcion = document.getElementById("ticket-desc").value;

      try {
        await api.post("/api/v1/tickets", {
          titulo,
          descripcion,
          prioridad,
          id_categoria,
        });
        closeModal();
        renderTicketsView(document.getElementById("view-container"));
      } catch (err) {
        document.getElementById("modal-feedback").innerHTML = renderAlert(
          err.message,
        );
      }
    });
}

// ----------------------------------------------------
// MODAL: DETALLE DE TICKET
// ----------------------------------------------------
async function showDetalleTicketModal(idTicket) {
  const modalRoot = document.getElementById("modal-root");
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-box" style="max-width:750px;">
        ${renderLoadingSpinner("Cargando detalle del ticket...")}
      </div>
    </div>
  `;

  try {
    const res = await api.get(`/api/v1/tickets/${idTicket}`);
    const { ticket, intervenciones, comentarios, historial } = res.data;

    let agenteSelectHtml = "";
    if (currentUser.rol === "admin") {
      const opts = cachedAgentes
        .map(
          (a) => `
        <option value="${a.id_usuario}" ${ticket.encargado == a.id_usuario ? "selected" : ""}>
          ${escapeHTML(a.nombre)} (${escapeHTML(a.email)})
        </option>
      `,
        )
        .join("");
      agenteSelectHtml = `
        <div class="card" style="margin-top:var(--space-4); background:var(--color-bg-subtle);">
          <h4>Asignar Agente Técnico (Admin)</h4>
          <form id="form-asignar-agente" style="display:flex; gap:var(--space-2); margin-top:var(--space-2);">
            <select id="select-agente" class="form-select" required>
              <option value="">Seleccionar agente...</option>
              ${opts}
            </select>
            <button type="submit" class="btn btn-primary btn-sm">Asignar</button>
          </form>
        </div>
      `;
    }

    let agenteIntervencionHtml = "";
    if (
      currentUser.rol === "agente" &&
      ticket.encargado == currentUser.id_usuario &&
      ticket.es_final != 1
    ) {
      agenteIntervencionHtml = `
        <div class="card" style="margin-top:var(--space-4); background:var(--color-bg-subtle);">
          <h4>Registrar Intervención Técnica (Agente)</h4>
          <form id="form-intervencion" style="margin-top:var(--space-2);">
            <div class="form-group">
              <label class="form-label">Tipo de intervención</label>
              <select id="intervencion-tipo" class="form-select">
                <option value="diagnostico">Diagnóstico</option>
                <option value="avance">Avance / Seguimiento</option>
                <option value="solucion">Solución Final</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Detalle técnico</label>
              <textarea id="intervencion-desc" class="form-textarea" required placeholder="Describe las pruebas realizadas o la solución aplicada..."></textarea>
            </div>
            <div class="form-group" style="display:flex; align-items:center; gap:0.5rem;">
              <input type="checkbox" id="intervencion-solucion">
              <label for="intervencion-solucion" style="font-size:var(--font-size-sm); font-weight:500;">
                Marcar como Solución Final (Cierra el ticket como Resuelto, RN-20)
              </label>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Registrar Intervención</button>
          </form>
        </div>
      `;
    }

    // Intervenciones
    let intervencionesList = intervenciones.length
      ? intervenciones
          .map(
            (i) => `
          <div style="border-left:3px solid var(--color-primary); padding-left:var(--space-3); margin-bottom:var(--space-3);">
            <div style="font-size:var(--font-size-xs); color:var(--color-text-muted);">
              <strong>${escapeHTML(i.encargado_nombre)}</strong> — <span style="text-transform:capitalize;">${escapeHTML(i.tipo)}</span> — ${new Date(i.fecha_intervencion).toLocaleString()}
              ${i.es_solucion == 1 ? '<span class="badge badge-resuelto" style="margin-left:0.5rem;">Solución Definitiva</span>' : ""}
            </div>
            <p style="margin-top:0.25rem; font-size:var(--font-size-sm);">${escapeHTML(i.descripcion)}</p>
          </div>
        `,
          )
          .join("")
      : '<p style="color:var(--color-text-muted); font-size:var(--font-size-sm);">Sin intervenciones registradas aún.</p>';

    // Comentarios
    let comentariosList = comentarios.length
      ? comentarios
          .map(
            (c) => `
          <div style="background:var(--color-bg-subtle); border-radius:var(--radius-sm); padding:var(--space-3); margin-bottom:var(--space-2);">
            <div style="font-size:var(--font-size-xs); color:var(--color-text-muted); display:flex; justify-content:space-between;">
              <strong>${escapeHTML(c.usuario_nombre)} (${escapeHTML(c.usuario_rol)})</strong>
              <span>${new Date(c.fecha_creacion).toLocaleString()}</span>
            </div>
            <p style="margin-top:0.25rem; font-size:var(--font-size-sm);">${escapeHTML(c.comentario)}</p>
          </div>
        `,
          )
          .join("")
      : '<p style="color:var(--color-text-muted); font-size:var(--font-size-sm);">No hay comentarios.</p>';

    // Historial
    let historialList = historial
      .map(
        (h) => `
      <div class="timeline-item">
        <div class="timeline-dot"></div>
        <div style="font-size:var(--font-size-xs); color:var(--color-text-muted);">
          ${new Date(h.fecha_cambio).toLocaleString()} — <strong>${escapeHTML(h.usuario_nombre)}</strong>
        </div>
        <div style="font-size:var(--font-size-sm);">
          ${escapeHTML(h.observacion || `Cambio a ${h.estado_nuevo_nombre}`)}
        </div>
      </div>
    `,
      )
      .join("");

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-box" style="max-width:750px;">
          <div style="display:flex; justify-content:space-between; align-items:start; border-bottom:1px solid var(--color-border); padding-bottom:var(--space-3);">
            <div>
              <h3>${escapeHTML(ticket.titulo)}</h3>
              <div style="font-size:var(--font-size-xs); color:var(--color-text-muted);">UUID: ${escapeHTML(ticket.id_ticket)}</div>
            </div>
            <button class="btn btn-secondary btn-sm" id="btn-cerrar-modal">✕ Cerrar</button>
          </div>

          <div id="modal-feedback" style="margin-top:var(--space-3);"></div>

          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:var(--space-3); margin-top:var(--space-4); background:var(--color-bg-subtle); padding:var(--space-3); border-radius:var(--radius-md); font-size:var(--font-size-sm);">
            <div><strong>Estado:</strong> ${renderEstadoBadge(ticket.estado_codigo, ticket.estado_nombre)}</div>
            <div><strong>Prioridad:</strong> <span style="text-transform:capitalize;">${escapeHTML(ticket.prioridad)}</span></div>
            <div><strong>Categoría:</strong> ${escapeHTML(ticket.categoria_nombre)}</div>
            <div><strong>Solicitante:</strong> ${escapeHTML(ticket.solicitante_nombre)}</div>
            <div><strong>Encargado:</strong> ${ticket.encargado_nombre ? escapeHTML(ticket.encargado_nombre) : "<em>Sin asignar</em>"}</div>
            <div><strong>Fecha:</strong> ${new Date(ticket.fecha_creacion).toLocaleDateString()}</div>
          </div>

          <div style="margin-top:var(--space-4);">
            <h4>Descripción</h4>
            <p style="font-size:var(--font-size-sm); color:var(--color-text-main); white-space:pre-wrap;">${escapeHTML(ticket.descripcion)}</p>
          </div>

          ${agenteSelectHtml}
          ${agenteIntervencionHtml}

          <!-- Sección Intervenciones Técnicas -->
          <div style="margin-top:var(--space-6);">
            <h4>Intervenciones Técnicas</h4>
            <div style="margin-top:var(--space-2);">${intervencionesList}</div>
          </div>

          <!-- Sección Comentarios -->
          <div style="margin-top:var(--space-6);">
            <h4>Comentarios</h4>
            <div style="margin-top:var(--space-2);">${comentariosList}</div>
            ${
              ticket.es_final != 1 || currentUser.rol === "admin"
                ? `
              <form id="form-comentario" style="margin-top:var(--space-3);">
                <div class="form-group">
                  <textarea id="comentario-texto" class="form-textarea" required placeholder="Escribe una respuesta o comentario..."></textarea>
                </div>
                <button type="submit" class="btn btn-primary btn-sm">Publicar Comentario</button>
              </form>
            `
                : '<p style="color:var(--color-text-muted); font-size:var(--font-size-xs); margin-top:0.5rem;">El ticket está resuelto. Ya no se admiten comentarios.</p>'
            }
          </div>

          <!-- Sección Historial de Auditoría -->
          <div style="margin-top:var(--space-6);">
            <h4>Bitácora de Auditoría (Historial)</h4>
            <div class="timeline">${historialList}</div>
          </div>
        </div>
      </div>
    `;

    document
      .getElementById("btn-cerrar-modal")
      ?.addEventListener("click", closeModal);

    // Asignación de agente (Admin)
    document
      .getElementById("form-asignar-agente")
      ?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const idAgente = document.getElementById("select-agente").value;
        try {
          await api.post(`/api/v1/tickets/${idTicket}/asignar`, {
            id_agente: idAgente,
          });
          showDetalleTicketModal(idTicket);
        } catch (err) {
          document.getElementById("modal-feedback").innerHTML = renderAlert(
            err.message,
          );
        }
      });

    // Registro de intervención (Agente)
    document
      .getElementById("form-intervencion")
      ?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const tipo = document.getElementById("intervencion-tipo").value;
        const descripcion = document.getElementById("intervencion-desc").value;
        const es_solucion =
          document.getElementById("intervencion-solucion").checked ||
          tipo === "solucion";

        try {
          await api.post(`/api/v1/tickets/${idTicket}/intervenciones`, {
            tipo,
            descripcion,
            es_solucion,
          });
          showDetalleTicketModal(idTicket);
        } catch (err) {
          document.getElementById("modal-feedback").innerHTML = renderAlert(
            err.message,
          );
        }
      });

    // Publicación de comentario
    document
      .getElementById("form-comentario")
      ?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const comentario = document.getElementById("comentario-texto").value;
        try {
          await api.post(`/api/v1/tickets/${idTicket}/comentarios`, {
            comentario,
          });
          showDetalleTicketModal(idTicket);
        } catch (err) {
          document.getElementById("modal-feedback").innerHTML = renderAlert(
            err.message,
          );
        }
      });
  } catch (err) {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-box">
          ${renderAlert(err.message)}
          <button class="btn btn-secondary" id="btn-cerrar-modal">Cerrar</button>
        </div>
      </div>
    `;
    document
      .getElementById("btn-cerrar-modal")
      ?.addEventListener("click", closeModal);
  }
}

// ----------------------------------------------------
// VISTA: DASHBOARD / MÉTRICAS (Admin)
// ----------------------------------------------------
async function renderDashboardView(container) {
  container.innerHTML = `
    <h2>Métricas del Sistema</h2>
    <div id="metrics-container">${renderLoadingSpinner("Calculando métricas...")}</div>
  `;

  try {
    const res = await api.get("/api/v1/dashboard/metrics");
    const m = res.data;

    let estadosHtml = m.por_estado
      .map(
        (e) => `
      <tr>
        <td>${renderEstadoBadge(e.codigo, e.nombre)}</td>
        <td><strong>${e.total}</strong></td>
      </tr>
    `,
      )
      .join("");

    let catHtml = m.por_categoria
      .map(
        (c) => `
      <tr>
        <td>${escapeHTML(c.nombre)}</td>
        <td><strong>${c.total}</strong></td>
      </tr>
    `,
      )
      .join("");

    document.getElementById("metrics-container").innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-num">${m.total_tickets}</div>
          <div class="kpi-label">Tickets Totales</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-num">${m.usuarios_activos}</div>
          <div class="kpi-label">Usuarios Activos</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-num">${m.invitaciones_pendientes}</div>
          <div class="kpi-label">Invitaciones Pendientes</div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:var(--space-4);">
        <div class="card">
          <h3>Tickets por Estado</h3>
          <div class="table-container" style="margin-top:var(--space-2);">
            <table><thead><tr><th>Estado</th><th>Cantidad</th></tr></thead><tbody>${estadosHtml}</tbody></table>
          </div>
        </div>
        <div class="card">
          <h3>Tickets por Categoría</h3>
          <div class="table-container" style="margin-top:var(--space-2);">
            <table><thead><tr><th>Categoría</th><th>Cantidad</th></tr></thead><tbody>${catHtml}</tbody></table>
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    document.getElementById("metrics-container").innerHTML = renderAlert(
      err.message,
    );
  }
}

// ----------------------------------------------------
// VISTA: INVITACIONES (Admin)
// ----------------------------------------------------
async function renderInvitacionesView(container) {
  container.innerHTML = `
    <h2>Control de Invitaciones (RN-01 a RN-04)</h2>
    <div class="card" style="margin-bottom:var(--space-6);">
      <h3>Emitir Nueva Invitación</h3>
      <div id="invitacion-feedback"></div>
      <form id="form-crear-invitacion" style="display:grid; grid-template-columns:1fr 180px 140px; gap:var(--space-3); margin-top:var(--space-3);">
        <input type="email" id="inv-email" class="form-input" required placeholder="correo@institucional.com">
        <select id="inv-rol" class="form-select">
          <option value="solicitante">Solicitante</option>
          <option value="agente">Agente</option>
          <option value="admin">Administrador</option>
        </select>
        <button type="submit" class="btn btn-primary">Emitir</button>
      </form>
      <div id="invitacion-enlace-box" style="margin-top:var(--space-3);"></div>
    </div>
    <div id="invitaciones-list-container">${renderLoadingSpinner()}</div>
  `;

  document
    .getElementById("form-crear-invitacion")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("inv-email").value;
      const rol = document.getElementById("inv-rol").value;
      const feedback = document.getElementById("invitacion-feedback");
      const enlaceBox = document.getElementById("invitacion-enlace-box");

      try {
        const res = await api.post("/api/v1/invitaciones", { email, rol });
        feedback.innerHTML = renderAlert(
          "Invitación creada exitosamente.",
          "success",
        );
        enlaceBox.innerHTML = `
        <div class="alert alert-info">
          <strong>Enlace de invitación generado:</strong><br>
          <input type="text" readonly value="${escapeHTML(res.data.enlace_invitacion)}" class="form-input" style="margin-top:0.5rem; background:#fff;" onclick="this.select()">
          <small style="color:var(--color-text-muted);">Válido hasta: ${escapeHTML(res.data.fecha_expiracion)}</small>
        </div>
      `;
        document.getElementById("inv-email").value = "";
        loadInvitacionesTable();
      } catch (err) {
        feedback.innerHTML = renderAlert(err.message);
      }
    });

  loadInvitacionesTable();
}

async function loadInvitacionesTable() {
  const container = document.getElementById("invitaciones-list-container");
  try {
    const res = await api.get("/api/v1/invitaciones");
    const invs = res.data || [];

    let rows = invs
      .map(
        (i) => `
      <tr>
        <td><strong>${escapeHTML(i.email)}</strong></td>
        <td>${renderRolBadge(i.rol)}</td>
        <td><span class="badge badge-${i.estado_invitacion === "pendiente" ? "asignado" : i.estado_invitacion === "utilizada" ? "resuelto" : "abierto"}">${escapeHTML(i.estado_invitacion)}</span></td>
        <td>${new Date(i.fecha_expiracion).toLocaleString()}</td>
        <td>${escapeHTML(i.admin_creador)}</td>
        <td>
          ${
            i.estado_invitacion === "pendiente"
              ? `
            <button class="btn btn-danger btn-sm btn-revocar-inv" data-id="${i.id_invitacion}">Revocar</button>
          `
              : '<span style="color:var(--color-text-muted); font-size:var(--font-size-xs);">N/A</span>'
          }
        </td>
      </tr>
    `,
      )
      .join("");

    container.innerHTML = `
      <div class="table-container">
        <table>
          <thead><tr><th>Email</th><th>Rol</th><th>Estado</th><th>Expiración</th><th>Creado Por</th><th>Acción</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    container.querySelectorAll(".btn-revocar-inv").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("¿Seguro que deseas revocar esta invitación?")) return;
        try {
          await api.delete(`/api/v1/invitaciones/${b.dataset.id}`);
          loadInvitacionesTable();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  } catch (err) {
    container.innerHTML = renderAlert(err.message);
  }
}

// ----------------------------------------------------
// VISTA: USUARIOS (Admin)
// ----------------------------------------------------
async function renderUsuariosView(container) {
  container.innerHTML = `
    <h2>Gestión de Cuentas de Usuario</h2>
    <div id="usuarios-table-container">${renderLoadingSpinner()}</div>
  `;

  try {
    const res = await api.get("/api/v1/usuarios");
    const users = res.data || [];

    let rows = users
      .map(
        (u) => `
      <tr>
        <td>${u.id_usuario}</td>
        <td><strong>${escapeHTML(u.nombre)}</strong></td>
        <td>${escapeHTML(u.email)}</td>
        <td>${renderRolBadge(u.rol)}</td>
        <td>
          <span class="badge ${u.estado_cuenta === "activo" ? "badge-resuelto" : "badge-abierto"}">
            ${escapeHTML(u.estado_cuenta)}
          </span>
        </td>
        <td>${new Date(u.fecha_registro).toLocaleDateString()}</td>
        <td>
          ${
            u.id_usuario != currentUser.id_usuario
              ? `
            <button class="btn btn-secondary btn-sm btn-toggle-estado" data-id="${u.id_usuario}" data-estado="${u.estado_cuenta}">
              ${u.estado_cuenta === "activo" ? "Desactivar" : "Activar"}
            </button>
          `
              : "<em>(Tú)</em>"
          }
        </td>
      </tr>
    `,
      )
      .join("");

    document.getElementById("usuarios-table-container").innerHTML = `
      <div class="table-container">
        <table>
          <thead><tr><th>ID</th><th>Nombre</th><th>Email</th><th>Rol</th><th>Estado</th><th>Registro</th><th>Acción</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    document.querySelectorAll(".btn-toggle-estado").forEach((b) => {
      b.addEventListener("click", async () => {
        const id = b.dataset.id;
        const nuevoEstado =
          b.dataset.estado === "activo" ? "inactivo" : "activo";
        try {
          await api.put(`/api/v1/usuarios/${id}`, {
            estado_cuenta: nuevoEstado,
          });
          renderUsuariosView(container);
        } catch (err) {
          alert(err.message);
        }
      });
    });
  } catch (err) {
    document.getElementById("usuarios-table-container").innerHTML = renderAlert(
      err.message,
    );
  }
}

// ----------------------------------------------------
// VISTA: CATEGORÍAS (Admin)
// ----------------------------------------------------
async function renderCategoriasView(container) {
  container.innerHTML = `
    <h2>Categorías de Soporte</h2>
    <div class="card" style="margin-bottom:var(--space-6);">
      <h3>Crear Categoría</h3>
      <div id="cat-feedback"></div>
      <form id="form-crear-cat" style="display:grid; grid-template-columns:1fr 2fr 120px; gap:var(--space-3); margin-top:var(--space-3);">
        <input type="text" id="cat-nombre" class="form-input" required placeholder="Nombre (ej. Base de Datos)">
        <input type="text" id="cat-desc" class="form-input" placeholder="Descripción breve...">
        <button type="submit" class="btn btn-primary">Crear</button>
      </form>
    </div>
    <div id="categorias-table-container">${renderLoadingSpinner()}</div>
  `;

  document
    .getElementById("form-crear-cat")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nombre = document.getElementById("cat-nombre").value;
      const descripcion = document.getElementById("cat-desc").value;

      try {
        await api.post("/api/v1/categorias", { nombre, descripcion });
        document.getElementById("cat-nombre").value = "";
        document.getElementById("cat-desc").value = "";
        await loadBaseData();
        loadCategoriasTable();
      } catch (err) {
        document.getElementById("cat-feedback").innerHTML = renderAlert(
          err.message,
        );
      }
    });

  loadCategoriasTable();
}

async function loadCategoriasTable() {
  const container = document.getElementById("categorias-table-container");
  try {
    const res = await api.get("/api/v1/categorias");
    const cats = res.data || [];

    let rows = cats
      .map(
        (c) => `
      <tr>
        <td>${c.id_categoria}</td>
        <td><strong>${escapeHTML(c.nombre)}</strong></td>
        <td>${escapeHTML(c.descripcion || "")}</td>
        <td><span class="badge ${c.estado == 1 ? "badge-resuelto" : "badge-abierto"}">${c.estado == 1 ? "Activa" : "Inactiva"}</span></td>
        <td>
          <button class="btn btn-secondary btn-sm btn-toggle-cat" data-id="${c.id_categoria}" data-estado="${c.estado}">
            ${c.estado == 1 ? "Deshabilitar" : "Habilitar"}
          </button>
        </td>
      </tr>
    `,
      )
      .join("");

    container.innerHTML = `
      <div class="table-container">
        <table>
          <thead><tr><th>ID</th><th>Nombre</th><th>Descripción</th><th>Estado</th><th>Acción</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    container.querySelectorAll(".btn-toggle-cat").forEach((b) => {
      b.addEventListener("click", async () => {
        const id = b.dataset.id;
        const nuevoEstado = b.dataset.estado == 1 ? 0 : 1;
        try {
          await api.put(`/api/v1/categorias/${id}`, { estado: nuevoEstado });
          await loadBaseData();
          loadCategoriasTable();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  } catch (err) {
    container.innerHTML = renderAlert(err.message);
  }
}

function closeModal() {
  const modalRoot = document.getElementById("modal-root");
  if (modalRoot) modalRoot.innerHTML = "";
}
