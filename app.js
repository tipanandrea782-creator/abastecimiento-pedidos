(() => {
  "use strict";

  const STORAGE_KEY = "abastecimiento_pedidos_v1";

  const PROFILES = [
    "Ventas",
    "Planificación",
    "Jefe de distribución",
    "Bodega y Despacho",
    "Reparto",
    "Analítica",
  ];

  const ROUTES = ["Norte", "Centro", "Sur"];

  const INITIAL_STOCK = {
    "Cola 500 ml": 100,
    "Naranja 1 L": 40,
    "Agua 600 ml": 20,
  };

  const PRESENTATIONS = Object.keys(INITIAL_STOCK);

  const DIFFERENCE_CAUSES = [
    "Falta de stock",
    "Rechazo de la tienda",
    "Producto dañado",
    "Tienda cerrada",
    "Otra",
  ];

  const FINAL_STATES = new Set([
    "Completo",
    "Parcial",
    "Sin entrega",
    "Sin procesar",
  ]);

  const EVALUATED_STATES = new Set(["Completo", "Parcial", "Sin entrega"]);

  const ALL_STATES_ORDERED = [
    "Registrado",
    "En corrección",
    "Sin procesar",
    "En planificación",
    "Evaluación de faltante",
    "Parcial autorizado",
    "Sin despacho",
    "Reservado",
    "Despachado",
    "Entrega registrada",
    "Diferencia registrada",
    "Conciliado",
    "Completo",
    "Parcial",
    "Sin entrega",
  ];

  let state = loadState();

  // Referencias DOM
  const el = {
    profileSelect: document.getElementById("profile-select"),
    activeProfileBadge: document.getElementById("active-profile-badge"),
    clockDisplay: document.getElementById("simulated-clock-display"),
    clockInput: document.getElementById("simulated-clock-input"),
    btnSetClock: document.getElementById("btn-set-clock"),
    btnAddHour: document.getElementById("btn-add-hour"),
    btnAddDay: document.getElementById("btn-add-day"),
    btnResetClock: document.getElementById("btn-reset-clock"),
    btnResetDemo: document.getElementById("btn-reset-demo"),
    stockList: document.getElementById("stock-list"),
    ordersSummary: document.getElementById("orders-summary"),
    feedbackBox: document.getElementById("feedback-box"),
    tabManagement: document.getElementById("tab-management"),
    tabTracking: document.getElementById("tab-tracking"),
    viewManagement: document.getElementById("view-management"),
    viewTracking: document.getElementById("view-tracking"),
    kpiGrid: document.getElementById("kpi-grid"),
    statusCountsBody: document.getElementById("status-counts-body"),
    causesSummaryBody: document.getElementById("causes-summary-body"),
    trackingSearch: document.getElementById("tracking-search"),
    trackingFilterState: document.getElementById("tracking-filter-state"),
    trackingFilterRoute: document.getElementById("tracking-filter-route"),
    btnClearTrackingFilters: document.getElementById("btn-clear-tracking-filters"),
    trackingMatchCount: document.getElementById("tracking-match-count"),
    trackingTableBody: document.getElementById("tracking-table-body"),
    newOrderForm: document.getElementById("new-order-form"),
    newTienda: document.getElementById("new-tienda"),
    newCorte: document.getElementById("new-corte"),
    newIdentificacion: document.getElementById("new-identificacion"),
    newCanal: document.getElementById("new-canal"),
    newRuta: document.getElementById("new-ruta"),
    newOrderLines: document.getElementById("new-order-lines"),
    btnAddNewLine: document.getElementById("btn-add-new-line"),
    filterState: document.getElementById("filter-state"),
    ordersListContainer: document.getElementById("orders-list-container"),
    orderDetailEmpty: document.getElementById("order-detail-empty"),
    orderDetailContent: document.getElementById("order-detail-content"),
  };

  function createInitialState() {
    return {
      activeProfile: "Ventas",
      activeView: "management",
      simulatedOffsetMs: 0,
      nextOrderSeq: 1,
      nextDispatchSeq: 1,
      stock: { ...INITIAL_STOCK },
      orders: [],
      selectedOrderId: null,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        stock: { ...INITIAL_STOCK, ...(parsed.stock || {}) },
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        activeProfile: PROFILES.includes(parsed.activeProfile)
          ? parsed.activeProfile
          : "Ventas",
        activeView: parsed.activeView === "tracking" ? "tracking" : "management",
      };
    } catch {
      return createInitialState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getSimulatedNowMs() {
    return Date.now() + (Number(state.simulatedOffsetMs) || 0);
  }

  function toDatetimeLocalValue(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  }

  function parseDatetimeLocal(val) {
    if (!val || typeof val !== "string") return NaN;
    const d = new Date(val);
    return d.getTime();
  }

  function formatDisplayDate(msOrIso) {
    const d = typeof msOrIso === "number" ? new Date(msOrIso) : new Date(msOrIso);
    if (Number.isNaN(d.getTime())) return "--";
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  }

  function formatSeq(prefix, num) {
    return `${prefix}-${String(num).padStart(4, "0")}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showFeedback(type, message, details = []) {
    const itemsHtml =
      details.length > 0
        ? `<ul>${details.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>`
        : "";
    el.feedbackBox.className = `feedback-box ${type}`;
    el.feedbackBox.innerHTML = `<div>${escapeHtml(message)}</div>${itemsHtml}`;
    el.feedbackBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function clearFeedback() {
    el.feedbackBox.className = "feedback-box hidden";
    el.feedbackBox.innerHTML = "";
  }

  function requireProfile(requiredProfile, actionLabel) {
    if (state.activeProfile !== requiredProfile) {
      showFeedback(
        "error",
        `Acción rechazada: el perfil activo "${state.activeProfile}" no tiene permiso para "${actionLabel}". El perfil responsable es "${requiredProfile}".`
      );
      return false;
    }
    return true;
  }

  function getSelectedOrder() {
    if (!state.selectedOrderId) return null;
    return state.orders.find((o) => o.id === state.selectedOrderId) || null;
  }

  function assertEditableAndState(order, expectedState, actionLabel) {
    if (!order) {
      showFeedback("error", "No se encontró el pedido seleccionado.");
      return false;
    }
    if (FINAL_STATES.has(order.estado)) {
      showFeedback(
        "error",
        `El pedido ${order.numero} está en estado FINAL (${order.estado}) y es de solo lectura.`
      );
      return false;
    }
    if (order.estado !== expectedState) {
      showFeedback(
        "error",
        `Transición no permitida para "${actionLabel}": el pedido está en estado "${order.estado}" y se requiere "${expectedState}".`
      );
      return false;
    }
    return true;
  }

  function addHistory(order, action, prevState, newState, observation) {
    order.historial.push({
      fecha: new Date(getSimulatedNowMs()).toISOString(),
      perfil: state.activeProfile,
      accion: action,
      estadoAnterior: prevState,
      estadoNuevo: newState,
      observacion: observation || "",
    });
  }

  function getStateBadgeClass(estado) {
    const map = {
      Registrado: "state-registrado",
      "En corrección": "state-correccion",
      "Sin procesar": "state-sin-procesar",
      "En planificación": "state-planificacion",
      "Evaluación de faltante": "state-faltante",
      "Parcial autorizado": "state-parcial-autorizado",
      "Sin despacho": "state-sin-despacho",
      Reservado: "state-reservado",
      Despachado: "state-despachado",
      "Entrega registrada": "state-entrega",
      "Diferencia registrada": "state-diferencia",
      Conciliado: "state-conciliado",
      Completo: "state-completo",
      Parcial: "state-parcial",
      "Sin entrega": "state-sin-entrega",
    };
    return map[estado] || "state-registrado";
  }

  // --- Lectura y validación de líneas en formularios ---
  function readLineRows(container) {
    const rows = Array.from(container.querySelectorAll(".line-row"));
    const parsedLines = [];
    const rowErrors = [];
    const seenPresentations = new Set();

    rows.forEach((row, index) => {
      const pres = row.querySelector(".line-pres").value.trim();
      const qtyRaw = row.querySelector(".line-qty").value.trim();

      // Si toda la fila está vacía, se omite al guardar un pedido incompleto
      if (!pres && !qtyRaw) {
        return;
      }

      if (!pres) {
        rowErrors.push(`Línea ${index + 1}: falta seleccionar la presentación.`);
        return;
      }

      if (!PRESENTATIONS.includes(pres)) {
        rowErrors.push(`Línea ${index + 1}: presentación no válida (${pres}).`);
        return;
      }

      if (seenPresentations.has(pres)) {
        rowErrors.push(
          `Línea ${index + 1}: la presentación "${pres}" está repetida. Agrupa la cantidad en una sola línea.`
        );
        return;
      }
      seenPresentations.add(pres);

      const qty = Number(qtyRaw);
      if (!qtyRaw || !Number.isInteger(qty) || qty <= 0) {
        rowErrors.push(
          `Línea ${index + 1} (${pres}): la cantidad debe ser un número entero mayor que 0.`
        );
        return;
      }

      parsedLines.push({
        presentacion: pres,
        solicitadas: qty,
        autorizadas: null,
        reservadas: 0,
        despachadas: 0,
        entregadas: 0,
        causaDiferencia: "",
      });
    });

    return { parsedLines, rowErrors };
  }

  function createLineRowElement(line = { presentacion: "", solicitadas: "" }) {
    const row = document.createElement("div");
    row.className = "line-row";

    const optionsHtml = PRESENTATIONS.map(
      (p) =>
        `<option value="${escapeHtml(p)}" ${
          line.presentacion === p ? "selected" : ""
        }>${escapeHtml(p)}</option>`
    ).join("");

    row.innerHTML = `
      <select class="line-pres" aria-label="Presentación">
        <option value="">-- Presentación --</option>
        ${optionsHtml}
      </select>
      <input type="number" class="line-qty" min="1" step="1" placeholder="Cajas" value="${
        line.solicitadas ? escapeHtml(line.solicitadas) : ""
      }" aria-label="Cantidad de cajas solicitadas" />
      <button type="button" class="btn btn-secondary btn-sm btn-remove-line">Quitar</button>
    `;

    row.querySelector(".btn-remove-line").addEventListener("click", () => {
      row.remove();
    });

    return row;
  }

  function resetNewOrderForm() {
    el.newTienda.value = "";
    el.newIdentificacion.value = "";
    el.newCanal.value = "Tradicional";
    el.newRuta.value = "";
    const defaultCutoff = new Date(getSimulatedNowMs() + 2 * 60 * 60 * 1000);
    defaultCutoff.setSeconds(0, 0);
    el.newCorte.value = toDatetimeLocalValue(defaultCutoff.getTime());
    el.newOrderLines.innerHTML = "";
    el.newOrderLines.appendChild(createLineRowElement());
  }

  // --- Validación común de completitud (Regla 2) ---
  function evaluateOrderCompleteness(fields) {
    const missing = [];
    if (!fields.tienda) missing.push("Tienda");
    if (!fields.identificacion) missing.push("Identificación ficticia");
    if (!fields.canal || fields.canal !== "Tradicional") {
      missing.push("Canal (Tradicional)");
    }
    if (!fields.ruta || !ROUTES.includes(fields.ruta)) {
      missing.push("Ruta (Norte, Centro o Sur)");
    }

    if (fields.rowErrors.length > 0) {
      missing.push(...fields.rowErrors);
    } else if (fields.lines.length === 0) {
      missing.push("Al menos una línea con presentación y cajas enteras mayores que 0");
    }

    if (Number.isNaN(fields.corteMs)) {
      missing.push("Fecha y hora de corte válida");
    }

    return missing;
  }

  // Regla 3: después de solicitar una corrección, la hora de corte queda fija.
  // Si se pudiera ampliar, el corte nunca vencería.
  function isCutoffLocked(order) {
    return order.historial.some((h) => h.estadoNuevo === "En corrección");
  }

  // --- Acciones del proceso ---

  function registrarPedido(event) {
    event.preventDefault();
    if (!requireProfile("Ventas", "Registrar pedido")) return;

    const tienda = el.newTienda.value.trim();
    const identificacion = el.newIdentificacion.value.trim();
    const canal = el.newCanal.value.trim() || "Tradicional";
    const ruta = el.newRuta.value.trim();
    const corteRaw = el.newCorte.value;
    const corteMs = parseDatetimeLocal(corteRaw);
    const nowMs = getSimulatedNowMs();

    const errors = [];
    if (!tienda) {
      errors.push("El campo Tienda es obligatorio para guardar el pedido.");
    }
    if (!corteRaw || Number.isNaN(corteMs)) {
      errors.push("La fecha y hora de corte es obligatoria.");
    } else if (corteMs <= nowMs) {
      errors.push(
        `La fecha y hora de corte debe ser futura respecto a la hora simulada actual (${formatDisplayDate(
          nowMs
        )}).`
      );
    }

    const { parsedLines, rowErrors } = readLineRows(el.newOrderLines);
    errors.push(...rowErrors);

    if (errors.length > 0) {
      showFeedback("error", "No se pudo registrar el pedido:", errors);
      return;
    }

    const numero = formatSeq("PED", state.nextOrderSeq++);
    const newOrder = {
      id: numero,
      numero,
      tienda,
      identificacion,
      canal,
      ruta,
      fechaCorte: new Date(corteMs).toISOString(),
      lineas: parsedLines,
      planRutaRevisado: false,
      ordenDespacho: null,
      respuestaTienda: "",
      estado: "Registrado",
      motivoCierre: "",
      historial: [],
    };

    const obs =
      parsedLines.length === 0 || !identificacion || !ruta
        ? "Pedido guardado con datos parciales (requiere validación antes de pasar a Planificación)."
        : "Pedido registrado con datos iniciales.";

    addHistory(newOrder, "Registrar pedido", "(inicio)", "Registrado", obs);

    state.orders.unshift(newOrder);
    state.selectedOrderId = newOrder.id;
    saveState();

    resetNewOrderForm();
    renderAll();
    showFeedback("success", `Pedido ${newOrder.numero} registrado en estado "Registrado".`);
  }

  function actualizarPedido(orderId) {
    if (!requireProfile("Ventas", "Actualizar pedido")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Registrado", "Actualizar pedido")) return;

    const tienda = document.getElementById("edit-tienda").value.trim();
    const identificacion = document.getElementById("edit-identificacion").value.trim();
    const ruta = document.getElementById("edit-ruta").value.trim();
    const corteRaw = document.getElementById("edit-corte").value;
    const originalCorteMs = new Date(order.fechaCorte).getTime();
    const cutoffLocked = isCutoffLocked(order);
    const corteMs =
      cutoffLocked || corteRaw === toDatetimeLocalValue(originalCorteMs)
        ? originalCorteMs
        : parseDatetimeLocal(corteRaw);
    const nowMs = getSimulatedNowMs();

    const errors = [];
    if (!tienda) {
      errors.push("El campo Tienda es obligatorio.");
    }
    if (!corteRaw || Number.isNaN(corteMs)) {
      errors.push("La fecha y hora de corte es obligatoria.");
    } else if (!cutoffLocked && corteMs <= nowMs) {
      errors.push(
        `La fecha y hora de corte debe ser futura respecto a la hora simulada actual (${formatDisplayDate(
          nowMs
        )}).`
      );
    }

    const linesContainer = document.getElementById("edit-order-lines");
    const { parsedLines, rowErrors } = readLineRows(linesContainer);
    errors.push(...rowErrors);

    if (errors.length > 0) {
      showFeedback("error", "No se pudieron guardar los cambios:", errors);
      return;
    }

    order.tienda = tienda;
    order.identificacion = identificacion;
    order.canal = "Tradicional";
    order.ruta = ruta;
    order.fechaCorte = new Date(corteMs).toISOString();
    order.lineas = parsedLines;

    addHistory(
      order,
      "Actualizar pedido",
      "Registrado",
      "Registrado",
      "Datos del pedido actualizados por Ventas."
    );

    saveState();
    renderAll();
    showFeedback("success", `Cambios guardados en el pedido ${order.numero}.`);
  }

  function validarPedido(orderId) {
    if (!requireProfile("Ventas", "Validar datos del pedido")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Registrado", "Validar datos")) return;

    const editTienda = document.getElementById("edit-tienda")?.value.trim() ?? order.tienda;
    const editIdentificacion =
      document.getElementById("edit-identificacion")?.value.trim() ?? order.identificacion;
    const editRuta = document.getElementById("edit-ruta")?.value.trim() ?? order.ruta;
    const editCorteRaw = document.getElementById("edit-corte")?.value;
    const editLinesEl = document.getElementById("edit-order-lines");

    let candidateLines = order.lineas;
    let rowErrors = [];
    if (editLinesEl) {
      const readRes = readLineRows(editLinesEl);
      candidateLines = readRes.parsedLines;
      rowErrors = readRes.rowErrors;
    }

    const originalCorteMs = new Date(order.fechaCorte).getTime();
    const corteMs =
      !editCorteRaw ||
      isCutoffLocked(order) ||
      editCorteRaw === toDatetimeLocalValue(originalCorteMs)
        ? originalCorteMs
        : parseDatetimeLocal(editCorteRaw);

    if (corteMs !== originalCorteMs && !(corteMs > getSimulatedNowMs())) {
      showFeedback(
        "error",
        "No se pudo validar: la nueva fecha y hora de corte debe ser futura respecto a la hora simulada actual."
      );
      return;
    }

    // Guardar valores parciales válidos antes de validar
    if (editTienda) order.tienda = editTienda;
    order.identificacion = editIdentificacion;
    order.ruta = editRuta;
    if (!Number.isNaN(corteMs)) {
      order.fechaCorte = new Date(corteMs).toISOString();
    }
    if (rowErrors.length === 0) {
      order.lineas = candidateLines;
    }

    const missing = evaluateOrderCompleteness({
      tienda: editTienda,
      identificacion: editIdentificacion,
      canal: order.canal,
      ruta: editRuta,
      corteMs,
      lines: candidateLines,
      rowErrors,
    });

    if (missing.length > 0) {
      const prev = order.estado;
      order.estado = "En corrección";
      addHistory(
        order,
        "Validar: datos incompletos; solicitar corrección",
        prev,
        "En corrección",
        `Campos faltantes o inválidos: ${missing.join("; ")}.`
      );
      saveState();
      renderAll();
      showFeedback(
        "warning",
        `Datos incompletos: no puede pasar a Planificación. El pedido ${order.numero} pasó a "En corrección" para solicitar corrección a la tienda. Campos faltantes o inválidos:`,
        missing
      );
      return;
    }

    const prev = order.estado;
    order.estado = "En planificación";
    addHistory(
      order,
      "Validar datos completos",
      prev,
      "En planificación",
      `Datos completos validados. Ruta asignada: ${order.ruta}.`
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Pedido ${order.numero} validado correctamente. Nuevo estado: "En planificación".`
    );
  }

  function registrarCorreccion(orderId) {
    if (!requireProfile("Ventas", "Registrar corrección antes del corte")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "En corrección", "Registrar corrección")) return;

    const nowMs = getSimulatedNowMs();
    const originalCorteMs = new Date(order.fechaCorte).getTime();

    // Regla 3: Solo se acepta corrección si hora actual <= corte
    if (nowMs > originalCorteMs) {
      renderAll(); // muestra el formulario de cierre, única acción permitida
      showFeedback(
        "error",
        `Acción rechazada: la hora de corte (${formatDisplayDate(
          originalCorteMs
        )}) ya venció respecto a la hora simulada (${formatDisplayDate(
          nowMs
        )}). La única acción permitida es cerrar el pedido como "Sin procesar" indicando el motivo.`
      );
      return;
    }

    const tienda = document.getElementById("corr-tienda").value.trim();
    const identificacion = document.getElementById("corr-identificacion").value.trim();
    const ruta = document.getElementById("corr-ruta").value.trim();
    const linesContainer = document.getElementById("corr-order-lines");
    const { parsedLines, rowErrors } = readLineRows(linesContainer);

    const errors = [];
    if (!tienda) errors.push("Tienda es obligatoria.");
    errors.push(...rowErrors);

    if (errors.length > 0) {
      showFeedback("error", "No se pudo registrar la corrección:", errors);
      return;
    }

    order.tienda = tienda;
    order.identificacion = identificacion;
    order.ruta = ruta;
    order.lineas = parsedLines;

    const prev = order.estado;
    order.estado = "Registrado";
    addHistory(
      order,
      "Corregido antes del corte",
      prev,
      "Registrado",
      "Corrección recibida antes del corte. El pedido vuelve a Registrado para validarse otra vez."
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Corrección registrada antes del corte. El pedido ${order.numero} volvió a "Registrado" para su nueva validación.`
    );
  }

  function cerrarSinProcesar(orderId) {
    if (!requireProfile("Ventas", "Cerrar sin procesar por corte vencido")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "En corrección", "Cerrar sin procesar")) return;

    const nowMs = getSimulatedNowMs();
    const corteMs = new Date(order.fechaCorte).getTime();

    if (nowMs <= corteMs) {
      showFeedback(
        "error",
        `No se puede cerrar sin procesar porque la hora de corte (${formatDisplayDate(
          corteMs
        )}) aún no ha vencido.`
      );
      return;
    }

    const motivo = document.getElementById("corr-motivo-cierre")?.value.trim() ?? "";
    if (!motivo) {
      showFeedback(
        "error",
        "Debes ingresar un motivo obligatorio para cerrar el pedido como Sin procesar."
      );
      return;
    }

    const prev = order.estado;
    order.estado = "Sin procesar";
    order.motivoCierre = motivo;

    addHistory(
      order,
      "Corte vencido; cerrar y notificar motivo",
      prev,
      "Sin procesar",
      `Motivo notificado: ${motivo}`
    );

    saveState();
    renderAll();
    showFeedback(
      "warning",
      `Pedido ${order.numero} cerrado en estado FINAL "Sin procesar" y notificado.`
    );
  }

  function calcularDisponibilidadStock(order, useAuthorized = false) {
    const requeridoPorPres = {};
    for (const line of order.lineas) {
      const qty = useAuthorized ? Number(line.autorizadas || 0) : line.solicitadas;
      requeridoPorPres[line.presentacion] =
        (requeridoPorPres[line.presentacion] || 0) + qty;
    }

    const faltantes = [];
    for (const [pres, req] of Object.entries(requeridoPorPres)) {
      const disp = state.stock[pres] ?? 0;
      if (req > disp) {
        faltantes.push({
          presentacion: pres,
          solicitadas: req,
          disponible: disp,
          deficit: req - disp,
        });
      }
    }

    return {
      alcanzaTodo: faltantes.length === 0,
      faltantes,
      requeridoPorPres,
    };
  }

  function confirmarReserva(orderId) {
    if (!requireProfile("Planificación", "Confirmar reserva y emitir orden de despacho")) {
      return;
    }

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "En planificación", "Confirmar reserva")) return;

    const chkRuta = document.getElementById("chk-plan-ruta");
    if (!chkRuta || !chkRuta.checked) {
      showFeedback(
        "error",
        'Planificación debe marcar la casilla "Plan de ruta revisado" antes de confirmar la reserva.'
      );
      return;
    }

    order.planRutaRevisado = true;

    // Regla 6: volver a comprobar el stock al confirmar la reserva
    const check = calcularDisponibilidadStock(order, false);
    if (!check.alcanzaTodo) {
      const detalles = check.faltantes.map(
        (f) =>
          `${f.presentacion}: solicitado ${f.solicitadas}, disponible ${f.disponible} (faltan ${f.deficit}).`
      );
      const prev = order.estado;
      order.estado = "Evaluación de faltante";
      addHistory(
        order,
        "No hay stock para todo el pedido",
        prev,
        "Evaluación de faltante",
        `Stock insuficiente al verificar reserva: ${detalles.join(" ")}`
      );
      saveState();
      renderAll();
      showFeedback(
        "warning",
        `Stock insuficiente para cubrir todo el pedido ${order.numero}. No se realizó reserva y pasó a "Evaluación de faltante".`,
        detalles
      );
      return;
    }

    for (const [pres, req] of Object.entries(check.requeridoPorPres)) {
      state.stock[pres] -= req;
    }
    for (const line of order.lineas) {
      line.reservadas = line.solicitadas;
    }

    order.ordenDespacho = formatSeq("OD", state.nextDispatchSeq++);

    const prev = order.estado;
    order.estado = "Reservado";
    addHistory(
      order,
      "Confirmar reserva y emitir orden de despacho",
      prev,
      "Reservado",
      `Plan de ruta "${order.ruta}" revisado. Stock descontado. Orden emitida: ${order.ordenDespacho}.`
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Reserva confirmada para ${order.numero}. Orden de despacho emitida: ${order.ordenDespacho}.`
    );
  }

  function enviarAEvaluacionFaltante(orderId) {
    if (!requireProfile("Planificación", "Enviar pedido a Evaluación de faltante")) {
      return;
    }

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "En planificación", "Evaluación de faltante")) return;

    const chkRuta = document.getElementById("chk-plan-ruta");
    if (!chkRuta || !chkRuta.checked) {
      showFeedback(
        "error",
        'Planificación debe marcar la casilla "Plan de ruta revisado" antes de evaluar el stock.'
      );
      return;
    }

    const check = calcularDisponibilidadStock(order, false);
    if (check.alcanzaTodo) {
      showFeedback(
        "info",
        "Actualmente sí hay stock disponible para todo el pedido. Puedes confirmar la reserva directamente."
      );
      return;
    }

    order.planRutaRevisado = true;
    const detalles = check.faltantes.map(
      (f) =>
        `${f.presentacion}: solicitado ${f.solicitadas}, disponible ${f.disponible} (faltan ${f.deficit}).`
    );

    const prev = order.estado;
    order.estado = "Evaluación de faltante";
    addHistory(
      order,
      "No hay stock para todo el pedido",
      prev,
      "Evaluación de faltante",
      `Plan de ruta "${order.ruta}" revisado. Faltante detectado: ${detalles.join(" ")}`
    );

    saveState();
    renderAll();
    showFeedback(
      "warning",
      `Pedido ${order.numero} enviado a "Evaluación de faltante" para decisión del Jefe de distribución.`,
      detalles
    );
  }

  function evaluarFaltante(orderId) {
    if (!requireProfile("Jefe de distribución", "Evaluar faltante y definir alternativa")) {
      return;
    }

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Evaluación de faltante", "Evaluar faltante")) return;

    const decision = document.querySelector('input[name="jefe-decision"]:checked')?.value;
    const motivo = document.getElementById("jefe-motivo")?.value.trim() ?? "";

    if (!decision) {
      showFeedback("error", "Selecciona si autorizas envío parcial o no autorizas despacho.");
      return;
    }
    if (!motivo) {
      showFeedback("error", "El motivo de la decisión del Jefe de distribución es obligatorio.");
      return;
    }

    if (decision === "rechazar") {
      const prev = order.estado;
      order.estado = "Sin despacho";
      order.motivoCierre = motivo;
      order.respuestaTienda = "No aplica (envío no autorizado)";
      order.lineas.forEach((l) => {
        l.autorizadas = 0;
        l.reservadas = 0;
        l.despachadas = 0;
        l.entregadas = 0;
        l.causaDiferencia = motivo;
      });

      addHistory(
        order,
        "No autoriza envío parcial; registra y notifica motivo",
        prev,
        "Sin despacho",
        `No habrá despacho. Motivo notificado: ${motivo}`
      );

      saveState();
      renderAll();
      showFeedback(
        "warning",
        `Pedido ${order.numero} pasó a "Sin despacho". Motivo aplicado a todas las líneas.`
      );
      return;
    }

    // Decisión: autorizar envío parcial
    const respuestaTienda = document.querySelector(
      'input[name="tienda-respuesta"]:checked'
    )?.value;
    if (respuestaTienda !== "Acepta" && respuestaTienda !== "No acepta") {
      showFeedback(
        "error",
        'Debes registrar obligatoriamente la respuesta de la tienda ("Acepta" o "No acepta").'
      );
      return;
    }

    const inputs = Array.from(document.querySelectorAll(".partial-auth-input"));
    const authorized = [];
    const errors = [];
    let totalAuth = 0;

    order.lineas.forEach((line, idx) => {
      const raw = inputs[idx]?.value.trim() ?? "";
      const qty = Number(raw);
      const disp = state.stock[line.presentacion] ?? 0;

      if (!raw || !Number.isInteger(qty) || qty < 0) {
        errors.push(`${line.presentacion}: ingresa un número entero mayor o igual a 0.`);
        return;
      }
      if (qty > line.solicitadas) {
        errors.push(
          `${line.presentacion}: lo autorizado (${qty}) no puede superar lo solicitado (${line.solicitadas}).`
        );
        return;
      }
      if (qty > disp) {
        errors.push(
          `${line.presentacion}: lo autorizado (${qty}) no puede superar el stock disponible (${disp}).`
        );
        return;
      }

      authorized.push(qty);
      totalAuth += qty;
    });

    if (errors.length > 0) {
      showFeedback("error", "No se pudo registrar la autorización parcial:", errors);
      return;
    }

    if (totalAuth <= 0) {
      showFeedback(
        "error",
        "En un envío parcial, el total de cajas autorizadas entre todas las líneas debe ser mayor que 0."
      );
      return;
    }

    order.respuestaTienda = respuestaTienda;

    // Regla 5: Si la tienda no acepta, pasa a Sin despacho aunque el jefe haya autorizado
    if (respuestaTienda === "No acepta") {
      const prev = order.estado;
      order.estado = "Sin despacho";
      order.motivoCierre = motivo;
      order.lineas.forEach((l) => {
        l.autorizadas = 0;
        l.reservadas = 0;
        l.despachadas = 0;
        l.entregadas = 0;
        l.causaDiferencia = motivo;
      });

      addHistory(
        order,
        "Envío parcial no aceptado por la tienda",
        prev,
        "Sin despacho",
        `Jefe propuso envío parcial (${totalAuth} cajas), pero la tienda respondió "No acepta". Motivo: ${motivo}`
      );

      saveState();
      renderAll();
      showFeedback(
        "warning",
        `La tienda no aceptó el envío parcial. El pedido ${order.numero} pasó a "Sin despacho" y el motivo se aplicó a todas las líneas.`
      );
      return;
    }

    // Tienda acepta -> Parcial autorizado
    const summaryParts = [];
    order.lineas.forEach((l, idx) => {
      l.autorizadas = authorized[idx];
      summaryParts.push(`${l.presentacion}: ${authorized[idx]}/${l.solicitadas}`);
    });

    const prev = order.estado;
    order.estado = "Parcial autorizado";
    order.motivoCierre = "";

    addHistory(
      order,
      "Autoriza envío parcial y tienda acepta",
      prev,
      "Parcial autorizado",
      `Cantidades autorizadas: ${summaryParts.join(", ")}. Tienda: Acepta. Motivo: ${motivo}`
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Envío parcial autorizado y aceptado por la tienda para ${order.numero}. Pendiente confirmación de reserva por Planificación.`
    );
  }

  function confirmarReservaParcial(orderId) {
    if (!requireProfile("Planificación", "Confirmar reserva parcial y emitir orden")) {
      return;
    }

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Parcial autorizado", "Confirmar reserva parcial")) {
      return;
    }

    // Regla 6: volver a comprobar el stock antes de reservar
    const check = calcularDisponibilidadStock(order, true);
    if (!check.alcanzaTodo) {
      const detalles = check.faltantes.map(
        (f) =>
          `${f.presentacion}: autorizado ${f.solicitadas}, disponible actual ${f.disponible} (faltan ${f.deficit}).`
      );
      const prev = order.estado;
      order.estado = "Evaluación de faltante";
      addHistory(
        order,
        "Stock insuficiente al revalidar reserva parcial",
        prev,
        "Evaluación de faltante",
        `No se realizó reserva porque el stock ya no alcanza: ${detalles.join(" ")}`
      );
      saveState();
      renderAll();
      showFeedback(
        "warning",
        `El stock disponible cambió y ya no cubre las cantidades autorizadas de ${order.numero}. No se reservó y regresó a "Evaluación de faltante".`,
        detalles
      );
      return;
    }

    for (const [pres, req] of Object.entries(check.requeridoPorPres)) {
      state.stock[pres] -= req;
    }
    for (const line of order.lineas) {
      line.reservadas = Number(line.autorizadas || 0);
    }

    order.ordenDespacho = formatSeq("OD", state.nextDispatchSeq++);

    const prev = order.estado;
    order.estado = "Reservado";
    addHistory(
      order,
      "Confirmar reserva parcial y emitir orden de despacho",
      prev,
      "Reservado",
      `Reserva parcial confirmada y stock descontado. Orden emitida: ${order.ordenDespacho}.`
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Reserva parcial confirmada para ${order.numero}. Orden emitida: ${order.ordenDespacho}.`
    );
  }

  function despacharPedido(orderId) {
    if (!requireProfile("Bodega y Despacho", "Preparar y despachar")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Reservado", "Preparar y despachar")) return;

    const inputs = Array.from(document.querySelectorAll(".dispatch-qty-input"));
    const quantities = [];
    const errors = [];

    order.lineas.forEach((line, idx) => {
      const raw = inputs[idx]?.value.trim() ?? "";
      const qty = Number(raw);
      if (!raw || !Number.isInteger(qty) || qty < 0) {
        errors.push(`${line.presentacion}: ingresa un entero mayor o igual a 0.`);
        return;
      }
      if (qty > line.reservadas) {
        errors.push(
          `${line.presentacion}: lo despachado (${qty}) no puede superar lo reservado (${line.reservadas}).`
        );
        return;
      }
      quantities.push(qty);
    });

    if (errors.length > 0) {
      showFeedback("error", "No se pudo registrar el despacho:", errors);
      return;
    }

    let returnedTotal = 0;
    order.lineas.forEach((line, idx) => {
      const qty = quantities[idx];
      const noDespachado = line.reservadas - qty;
      if (noDespachado > 0) {
        state.stock[line.presentacion] += noDespachado;
        returnedTotal += noDespachado;
      }
      line.despachadas = qty;
    });

    const prev = order.estado;
    order.estado = "Despachado";
    const obs =
      returnedTotal > 0
        ? `Despacho ejecutado (${order.ordenDespacho}). ${returnedTotal} caja(s) reservadas no despachadas retornaron al stock disponible.`
        : `Las cajas reservadas fueron preparadas y despachadas (${order.ordenDespacho}).`;

    addHistory(order, "Preparar y despachar", prev, "Despachado", obs);

    saveState();
    renderAll();
    showFeedback("success", `Pedido ${order.numero} marcado como "Despachado".`);
  }

  function registrarEntrega(orderId) {
    if (!requireProfile("Reparto", "Registrar cajas recibidas por línea")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Despachado", "Registrar entrega")) return;

    const inputs = Array.from(document.querySelectorAll(".delivery-qty-input"));
    const quantities = [];
    const errors = [];

    order.lineas.forEach((line, idx) => {
      const raw = inputs[idx]?.value.trim() ?? "";
      const qty = Number(raw);
      if (!raw || !Number.isInteger(qty) || qty < 0) {
        errors.push(`${line.presentacion}: ingresa un entero mayor o igual a 0.`);
        return;
      }
      if (qty > line.despachadas) {
        errors.push(
          `${line.presentacion}: lo entregado (${qty}) no puede superar lo despachado (${line.despachadas}).`
        );
        return;
      }
      quantities.push(qty);
    });

    if (errors.length > 0) {
      showFeedback("error", "No se pudo registrar la entrega:", errors);
      return;
    }

    order.lineas.forEach((line, idx) => {
      line.entregadas = quantities[idx];
    });

    const prev = order.estado;
    order.estado = "Entrega registrada";
    addHistory(
      order,
      "Registrar cajas recibidas por línea",
      prev,
      "Entrega registrada",
      "Reparto registró las cantidades recibidas por la tienda."
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Entrega registrada para ${order.numero}. Nuevo estado: "Entrega registrada".`
    );
  }

  function conciliarPedido(orderId) {
    if (!requireProfile("Bodega y Despacho", "Verificar entrega y conciliar")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Entrega registrada", "Conciliar entrega")) return;

    // Regla 9: ¿Se entregó todo? compara entregado con SOLICITADO
    const diffs = order.lineas.filter((l) => l.entregadas !== l.solicitadas);
    if (diffs.length > 0) {
      const details = diffs.map(
        (d) =>
          `${d.presentacion}: solicitado ${d.solicitadas}, entregado ${d.entregadas}.`
      );
      showFeedback(
        "error",
        "No se entregó todo lo solicitado: primero debes registrar la diferencia y la causa por línea.",
        details
      );
      return;
    }

    const prev = order.estado;
    order.estado = "Conciliado";
    addHistory(
      order,
      "Se entregó todo lo solicitado; conciliar",
      prev,
      "Conciliado",
      "Se verificó que lo entregado coincide al 100% con lo solicitado en todas las líneas."
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Pedido ${order.numero} conciliado correctamente. Pendiente cierre por Analítica.`
    );
  }

  function registrarDiferencia(orderId) {
    if (!requireProfile("Bodega y Despacho", "Registrar diferencia y causa por línea")) {
      return;
    }

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Entrega registrada", "Registrar diferencia")) return;

    const diffs = order.lineas.filter((l) => l.entregadas !== l.solicitadas);
    if (diffs.length === 0) {
      showFeedback(
        "info",
        "No existen diferencias frente a lo solicitado. Puedes conciliar directamente."
      );
      return;
    }

    const errors = [];
    const causesByIdx = {};

    order.lineas.forEach((line, idx) => {
      if (line.entregadas === line.solicitadas) {
        causesByIdx[idx] = "";
        return;
      }

      const selectEl = document.querySelector(`.diff-cause-select[data-idx="${idx}"]`);
      const detailEl = document.querySelector(`.diff-cause-detail[data-idx="${idx}"]`);
      const cause = selectEl?.value.trim() ?? "";
      const detail = detailEl?.value.trim() ?? "";

      if (!DIFFERENCE_CAUSES.includes(cause)) {
        errors.push(`${line.presentacion}: selecciona una causa de diferencia.`);
        return;
      }
      if (cause === "Otra" && !detail) {
        errors.push(`${line.presentacion}: al elegir "Otra" debes escribir el detalle.`);
        return;
      }

      causesByIdx[idx] =
        cause === "Otra"
          ? `Otra: ${detail}`
          : detail
          ? `${cause} (${detail})`
          : cause;
    });

    if (errors.length > 0) {
      showFeedback("error", "No se pudieron registrar las diferencias:", errors);
      return;
    }

    const obsParts = [];
    order.lineas.forEach((line, idx) => {
      line.causaDiferencia = causesByIdx[idx];
      if (line.causaDiferencia) {
        obsParts.push(
          `${line.presentacion} (${line.entregadas}/${line.solicitadas}): ${line.causaDiferencia}`
        );
      }
    });

    const prev = order.estado;
    order.estado = "Diferencia registrada";
    addHistory(
      order,
      "No se entregó todo; registrar diferencia y causa",
      prev,
      "Diferencia registrada",
      obsParts.join("; ")
    );

    saveState();
    renderAll();
    showFeedback(
      "warning",
      `Diferencias y causas registradas para ${order.numero}. Pendiente conciliación por Bodega y Despacho.`
    );
  }

  function conciliarConDiferencia(orderId) {
    if (!requireProfile("Bodega y Despacho", "Conciliar pedido con diferencias")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Diferencia registrada", "Conciliar")) return;

    const prev = order.estado;
    order.estado = "Conciliado";
    addHistory(
      order,
      "Conciliar",
      prev,
      "Conciliado",
      "Conciliación completada con diferencias y causas registradas por línea."
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Pedido ${order.numero} conciliado con sus diferencias. Pendiente cierre por Analítica.`
    );
  }

  function conciliarSinDespacho(orderId) {
    if (!requireProfile("Bodega y Despacho", "Conciliar con 0 cajas entregadas")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Sin despacho", "Conciliar sin despacho")) return;

    // Regla 11: motivo del jefe aplicado a todas las líneas como causa
    const motivo = order.motivoCierre || "Sin despacho autorizado.";
    order.lineas.forEach((l) => {
      l.reservadas = 0;
      l.despachadas = 0;
      l.entregadas = 0;
      if (!l.causaDiferencia) {
        l.causaDiferencia = motivo;
      }
    });

    const prev = order.estado;
    order.estado = "Conciliado";
    addHistory(
      order,
      "Conciliar con 0 cajas entregadas",
      prev,
      "Conciliado",
      `Conciliación sin entrega (0 cajas). Causa aplicada a todas las líneas: ${motivo}`
    );

    saveState();
    renderAll();
    showFeedback(
      "success",
      `Pedido ${order.numero} conciliado con 0 cajas entregadas. Pendiente cierre por Analítica.`
    );
  }

  function cerrarIndicadores(orderId) {
    if (!requireProfile("Analítica", "Actualizar indicadores y cerrar el pedido")) return;

    const order = state.orders.find((o) => o.id === orderId);
    if (!assertEditableAndState(order, "Conciliado", "Actualizar indicadores")) return;

    // Regla 12: Completo si entregado = solicitado en todas las líneas; Sin entrega si total entregado = 0; Parcial en los demás casos.
    const allFull = order.lineas.every((l) => l.entregadas === l.solicitadas);
    const totalDelivered = order.lineas.reduce((acc, l) => acc + l.entregadas, 0);
    const totalRequested = order.lineas.reduce((acc, l) => acc + l.solicitadas, 0);

    let finalState = "Parcial";
    if (allFull) {
      finalState = "Completo";
    } else if (totalDelivered === 0) {
      finalState = "Sin entrega";
    }

    const prev = order.estado;
    order.estado = finalState;
    if (finalState === "Completo") {
      order.motivoCierre = "Pedido abastecido y entregado en su totalidad.";
    } else if (finalState === "Sin entrega") {
      order.motivoCierre =
        order.motivoCierre || "Pedido cerrado sin cajas entregadas (0 cajas).";
    } else {
      order.motivoCierre =
        order.motivoCierre ||
        `Entrega parcial: ${totalDelivered} de ${totalRequested} cajas solicitadas.`;
    }

    addHistory(
      order,
      "Actualizar indicadores",
      prev,
      finalState,
      `Cierre definitivo en SIG como "${finalState}". Entregado: ${totalDelivered} de ${totalRequested} caja(s) solicitadas.`
    );

    saveState();
    renderAll();
    showFeedback(
      finalState === "Completo" ? "success" : "warning",
      `Indicadores actualizados. Pedido ${order.numero} cerrado en estado FINAL "${finalState}".`
    );
  }

  // --- Renderizado ---

  function renderClock() {
    const nowMs = getSimulatedNowMs();
    el.clockDisplay.textContent = formatDisplayDate(nowMs);
    el.clockInput.value = toDatetimeLocalValue(nowMs);
  }

  function renderProfile() {
    el.profileSelect.value = state.activeProfile;
    el.activeProfileBadge.textContent = state.activeProfile;
  }

  function renderStockAndSummary() {
    el.stockList.innerHTML = PRESENTATIONS.map((pres) => {
      const qty = state.stock[pres] ?? 0;
      const qtyClass = qty === 0 ? "zero" : qty <= 15 ? "low" : "";
      return `
        <div class="stock-item">
          <span class="stock-name">${escapeHtml(pres)}</span>
          <span class="stock-qty ${qtyClass}">${qty}</span>
        </div>
      `;
    }).join("");

    const counts = {};
    for (const o of state.orders) {
      counts[o.estado] = (counts[o.estado] || 0) + 1;
    }

    const entries = Object.entries(counts);
    if (entries.length === 0) {
      el.ordersSummary.innerHTML =
        '<span class="summary-pill">Total pedidos: <strong>0</strong></span>';
    } else {
      el.ordersSummary.innerHTML = [
        `<span class="summary-pill">Total pedidos: <strong>${state.orders.length}</strong></span>`,
        ...entries.map(
          ([st, cnt]) =>
            `<span class="summary-pill">${escapeHtml(st)}: <strong>${cnt}</strong></span>`
        ),
      ].join("");
    }
  }

  function renderOrdersList() {
    const filter = el.filterState.value;
    const filtered =
      filter === "TODOS"
        ? state.orders
        : state.orders.filter((o) => o.estado === filter);

    if (filtered.length === 0) {
      el.ordersListContainer.innerHTML =
        '<p class="muted">No hay pedidos registrados para mostrar con el filtro actual.</p>';
      return;
    }

    el.ordersListContainer.innerHTML = filtered
      .map((order) => {
        const totalReq = order.lineas.reduce((s, l) => s + l.solicitadas, 0);
        const isSelected = order.id === state.selectedOrderId;
        const odText = order.ordenDespacho ? ` · ${escapeHtml(order.ordenDespacho)}` : "";
        return `
          <button type="button" class="order-item ${
            isSelected ? "selected" : ""
          }" data-order-id="${escapeHtml(order.id)}">
            <div class="order-item-top">
              <strong>${escapeHtml(order.numero)} — ${escapeHtml(order.tienda)}</strong>
              <span class="state-badge ${getStateBadgeClass(order.estado)}">${escapeHtml(
          order.estado
        )}</span>
            </div>
            <div class="order-item-meta">
              <span>Ruta: ${escapeHtml(order.ruta || "Sin asignar")}</span>
              <span>Corte: ${escapeHtml(formatDisplayDate(order.fechaCorte))}</span>
              <span>Cajas sol.: ${totalReq}${odText}</span>
            </div>
          </button>
        `;
      })
      .join("");

    el.ordersListContainer.querySelectorAll(".order-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedOrderId = btn.dataset.orderId;
        saveState();
        clearFeedback();
        renderAll();
      });
    });
  }

  function renderDetailActionPanel(order) {
    if (FINAL_STATES.has(order.estado)) {
      const bannerClass =
        order.estado === "Completo"
          ? "readonly-banner"
          : order.estado === "Parcial"
          ? "readonly-banner readonly-partial"
          : "readonly-banner readonly-warn";

      return `
        <div class="${bannerClass}">
          Pedido cerrado en estado FINAL (${escapeHtml(order.estado)}). Es de solo lectura.
          ${
            order.motivoCierre
              ? `<div style="font-weight: 400; margin-top: 0.25rem;">Motivo / Cierre: ${escapeHtml(
                  order.motivoCierre
                )}</div>`
              : ""
          }
        </div>
      `;
    }

    if (order.estado === "Registrado") {
      const routeOpts = ROUTES.map(
        (r) =>
          `<option value="${escapeHtml(r)}" ${
            order.ruta === r ? "selected" : ""
          }>${escapeHtml(r)}</option>`
      ).join("");

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Gestión y validación del pedido (Registrado)</h3>
            <span class="role-chip">Responsable: Ventas</span>
          </div>
          <p class="help-text">
            Al validar, si los datos están completos pasará a <strong>En planificación</strong>; si falta algún dato obligatorio, se listarán los faltantes y pasará a <strong>En corrección</strong>.
          </p>

          <div class="form-grid">
            <div class="form-field">
              <label for="edit-tienda">Tienda *</label>
              <input type="text" id="edit-tienda" value="${escapeHtml(order.tienda)}" />
            </div>
            <div class="form-field">
              <label for="edit-corte">Fecha y hora de corte *</label>
              <input type="datetime-local" id="edit-corte" value="${escapeHtml(
                toDatetimeLocalValue(new Date(order.fechaCorte).getTime())
              )}" ${isCutoffLocked(order) ? "readonly" : ""} />
            </div>
            <div class="form-field">
              <label for="edit-identificacion">Identificación ficticia *</label>
              <input type="text" id="edit-identificacion" value="${escapeHtml(
                order.identificacion
              )}" />
            </div>
            <div class="form-field">
              <label for="edit-ruta">Ruta *</label>
              <select id="edit-ruta">
                <option value="">-- Sin asignar --</option>
                ${routeOpts}
              </select>
            </div>
          </div>

          <div class="lines-editor">
            <div class="lines-editor-header">
              <h3>Editar líneas del pedido</h3>
              <button type="button" id="btn-add-edit-line" class="btn btn-secondary btn-sm">+ Agregar línea</button>
            </div>
            <div id="edit-order-lines" class="lines-list"></div>
          </div>

          <div class="form-actions">
            <button type="button" id="btn-save-edit" class="btn btn-secondary">Guardar cambios</button>
            <button type="button" id="btn-validate-order" class="btn btn-primary">Validar pedido</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "En corrección") {
      const nowMs = getSimulatedNowMs();
      const corteMs = new Date(order.fechaCorte).getTime();
      const corteVencido = nowMs > corteMs;

      if (corteVencido) {
        return `
          <div class="action-panel">
            <div class="action-panel-header">
              <h3>Corte vencido (En corrección)</h3>
              <span class="role-chip">Responsable: Ventas</span>
            </div>
            <p class="help-text cutoff-expired">
              La hora simulada (${escapeHtml(
                formatDisplayDate(nowMs)
              )}) superó la hora de corte (${escapeHtml(
          formatDisplayDate(corteMs)
        )}). La única acción permitida es cerrar y notificar el motivo.
            </p>
            <div class="form-field">
              <label for="corr-motivo-cierre">Motivo de cierre obligatorio *</label>
              <textarea id="corr-motivo-cierre" rows="2" placeholder="Ej. La tienda no envió la corrección antes de la hora de corte."></textarea>
            </div>
            <div class="form-actions">
              <button type="button" id="btn-close-unprocessed" class="btn btn-danger">Cerrar y notificar (Sin procesar)</button>
            </div>
          </div>
        `;
      }

      const routeOpts = ROUTES.map(
        (r) =>
          `<option value="${escapeHtml(r)}" ${
            order.ruta === r ? "selected" : ""
          }>${escapeHtml(r)}</option>`
      ).join("");

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Corrección solicitada a la tienda (En corrección)</h3>
            <span class="role-chip">Responsable: Ventas</span>
          </div>
          <p class="help-text">
            Aún estás dentro del corte (vence: <strong>${escapeHtml(
              formatDisplayDate(corteMs)
            )}</strong>). Completa los datos corregidos para devolver el pedido a <strong>Registrado</strong> y volver a validarlo.
          </p>

          <div class="form-grid">
            <div class="form-field">
              <label for="corr-tienda">Tienda *</label>
              <input type="text" id="corr-tienda" value="${escapeHtml(order.tienda)}" />
            </div>
            <div class="form-field">
              <label for="corr-corte">Fecha y hora de corte (no modificable)</label>
              <input type="datetime-local" id="corr-corte" value="${escapeHtml(
                toDatetimeLocalValue(corteMs)
              )}" readonly />
            </div>
            <div class="form-field">
              <label for="corr-identificacion">Identificación ficticia *</label>
              <input type="text" id="corr-identificacion" value="${escapeHtml(
                order.identificacion
              )}" />
            </div>
            <div class="form-field">
              <label for="corr-ruta">Ruta *</label>
              <select id="corr-ruta">
                <option value="">-- Sin asignar --</option>
                ${routeOpts}
              </select>
            </div>
          </div>

          <div class="lines-editor">
            <div class="lines-editor-header">
              <h3>Corregir líneas del pedido</h3>
              <button type="button" id="btn-add-corr-line" class="btn btn-secondary btn-sm">+ Agregar línea</button>
            </div>
            <div id="corr-order-lines" class="lines-list"></div>
          </div>

          <div class="form-actions">
            <button type="button" id="btn-submit-correction" class="btn btn-primary">Registrar corrección (antes del corte)</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "En planificación") {
      const check = calcularDisponibilidadStock(order, false);
      const stockRows = Object.entries(check.requeridoPorPres)
        .map(([pres, req]) => {
          const disp = state.stock[pres] ?? 0;
          const ok = req <= disp;
          return `
            <tr>
              <td>${escapeHtml(pres)}</td>
              <td>${req}</td>
              <td>${disp}</td>
              <td><strong>${ok ? "Alcanza" : "Insuficiente"}</strong></td>
            </tr>
          `;
        })
        .join("");

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Revisión de ruta y stock (En planificación)</h3>
            <span class="role-chip">Responsable: Planificación</span>
          </div>

          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Presentación</th>
                  <th>Total solicitado</th>
                  <th>Stock disponible</th>
                  <th>Evaluación</th>
                </tr>
              </thead>
              <tbody>${stockRows}</tbody>
            </table>
          </div>

          <label class="checkbox-row">
            <input type="checkbox" id="chk-plan-ruta" ${
              order.planRutaRevisado ? "checked" : ""
            } />
            Plan de ruta revisado (${escapeHtml(order.ruta)})
          </label>

          <div class="form-actions">
            ${
              check.alcanzaTodo
                ? `<button type="button" id="btn-confirm-reserve" class="btn btn-primary">Confirmar reserva y emitir orden de despacho</button>`
                : `<button type="button" id="btn-send-shortage" class="btn btn-primary">Enviar a Evaluación de faltante</button>`
            }
          </div>
        </div>
      `;
    }

    if (order.estado === "Evaluación de faltante") {
      const rows = order.lineas
        .map((l, idx) => {
          const disp = state.stock[l.presentacion] ?? 0;
          const suggested = Math.min(l.solicitadas, disp);
          return `
            <tr>
              <td>${escapeHtml(l.presentacion)}</td>
              <td>${l.solicitadas}</td>
              <td>${disp}</td>
              <td>
                <input type="number" class="partial-auth-input" data-idx="${idx}" min="0" max="${Math.min(
            l.solicitadas,
            disp
          )}" step="1" value="${suggested}" aria-label="Cajas autorizadas para ${escapeHtml(
            l.presentacion
          )}" />
              </td>
            </tr>
          `;
        })
        .join("");

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Evaluación de faltante y alternativa (Evaluación de faltante)</h3>
            <span class="role-chip">Responsable: Jefe de distribución</span>
          </div>
          <p class="help-text">
            Si autorizas envío parcial, las cantidades no pueden superar lo solicitado ni el stock disponible, y el total debe ser mayor que 0. Además es obligatorio registrar la respuesta de la tienda y el motivo.
          </p>

          <div class="radio-group" role="radiogroup" aria-label="Decisión del Jefe de distribución">
            <label class="radio-option">
              <input type="radio" name="jefe-decision" value="autorizar" checked />
              Autorizar envío parcial
            </label>
            <label class="radio-option">
              <input type="radio" name="jefe-decision" value="rechazar" />
              No autorizar envío (Sin despacho)
            </label>
          </div>

          <div id="jefe-partial-section">
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Presentación</th>
                    <th>Solicitadas</th>
                    <th>Disponible</th>
                    <th>Autorizadas</th>
                  </tr>
                </thead>
                <tbody>${rows}</tbody>
              </table>
            </div>

            <div class="form-field" style="margin-bottom: 0.75rem;">
              <label>Respuesta de la tienda *</label>
              <div class="radio-group" style="margin: 0.25rem 0 0;">
                <label class="radio-option">
                  <input type="radio" name="tienda-respuesta" value="Acepta" />
                  Acepta
                </label>
                <label class="radio-option">
                  <input type="radio" name="tienda-respuesta" value="No acepta" />
                  No acepta
                </label>
              </div>
            </div>
          </div>

          <div class="form-field">
            <label for="jefe-motivo">Motivo / observación obligatoria *</label>
            <textarea id="jefe-motivo" rows="2" placeholder="Ej. Faltante de stock en bodega; se acuerda envío parcial o cancelación."></textarea>
          </div>

          <div class="form-actions">
            <button type="button" id="btn-evaluate-shortage" class="btn btn-primary">Registrar decisión</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "Parcial autorizado") {
      const check = calcularDisponibilidadStock(order, true);
      const rows = order.lineas
        .map((l) => {
          const disp = state.stock[l.presentacion] ?? 0;
          const auth = Number(l.autorizadas || 0);
          const ok = auth <= disp;
          return `
            <tr>
              <td>${escapeHtml(l.presentacion)}</td>
              <td>${l.solicitadas}</td>
              <td><strong>${auth}</strong></td>
              <td>${disp}</td>
              <td><strong>${ok ? "Alcanza" : "Insuficiente"}</strong></td>
            </tr>
          `;
        })
        .join("");

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Confirmar reserva de envío parcial (Parcial autorizado)</h3>
            <span class="role-chip">Responsable: Planificación</span>
          </div>
          <p class="help-text">
            La tienda aceptó el envío parcial. Al confirmar se volverá a validar el stock actual: si alcanza, se reserva y emite orden de despacho; si ya no alcanza, regresará a <strong>Evaluación de faltante</strong> sin reservar.
          </p>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Presentación</th>
                  <th>Solicitadas</th>
                  <th>Autorizadas</th>
                  <th>Stock actual</th>
                  <th>Revalidación</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          ${
            !check.alcanzaTodo
              ? `<div class="notice-stage">Atención: el stock actual bajó y ya no alcanza para lo autorizado. Al confirmar, el pedido volverá a Evaluación de faltante sin reservar.</div>`
              : ""
          }
          <div class="form-actions">
            <button type="button" id="btn-confirm-partial-reserve" class="btn btn-primary">Confirmar reserva y emitir orden de despacho</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "Sin despacho") {
      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Conciliación sin despacho (Sin despacho)</h3>
            <span class="role-chip">Responsable: Bodega y Despacho</span>
          </div>
          <p class="help-text">
            No habrá despacho para este pedido. Motivo del Jefe de distribución aplicado como causa a todas las líneas: <strong>${escapeHtml(
              order.motivoCierre
            )}</strong>.
          </p>
          <div class="form-actions">
            <button type="button" id="btn-reconcile-no-dispatch" class="btn btn-primary">Conciliar con 0 cajas entregadas</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "Reservado") {
      const rows = order.lineas
        .map(
          (l, idx) => `
          <tr>
            <td>${escapeHtml(l.presentacion)}</td>
            <td>${l.reservadas}</td>
            <td>
              <input type="number" class="dispatch-qty-input" data-idx="${idx}" min="0" max="${
            l.reservadas
          }" step="1" value="${l.reservadas}" aria-label="Cajas despachadas de ${escapeHtml(
            l.presentacion
          )}" />
            </td>
          </tr>
        `
        )
        .join("");

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Preparación y despacho (Reservado)</h3>
            <span class="role-chip">Responsable: Bodega y Despacho</span>
          </div>
          <p class="help-text">
            Orden de despacho: <strong>${escapeHtml(order.ordenDespacho)}</strong>. Lo despachado no puede superar lo reservado. Si despachas menos, la diferencia vuelve al stock disponible.
          </p>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Presentación</th>
                  <th>Reservadas</th>
                  <th>Cajas a despachar</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div class="form-actions">
            <button type="button" id="btn-dispatch-order" class="btn btn-primary">Preparar y despachar</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "Despachado") {
      const rows = order.lineas
        .map(
          (l, idx) => `
          <tr>
            <td>${escapeHtml(l.presentacion)}</td>
            <td>${l.despachadas}</td>
            <td>
              <input type="number" class="delivery-qty-input" data-idx="${idx}" min="0" max="${
            l.despachadas
          }" step="1" value="${l.despachadas}" aria-label="Cajas recibidas de ${escapeHtml(
            l.presentacion
          )}" />
            </td>
          </tr>
        `
        )
        .join("");

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Registro de entrega en tienda (Despachado)</h3>
            <span class="role-chip">Responsable: Reparto</span>
          </div>
          <p class="help-text">
            Registra las cajas efectivamente recibidas por línea (no pueden superar las despachadas).
          </p>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Presentación</th>
                  <th>Despachadas</th>
                  <th>Cajas recibidas</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div class="form-actions">
            <button type="button" id="btn-register-delivery" class="btn btn-primary">Registrar cajas recibidas</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "Entrega registrada") {
      const allFull = order.lineas.every((l) => l.entregadas === l.solicitadas);

      if (allFull) {
        return `
          <div class="action-panel">
            <div class="action-panel-header">
              <h3>Verificación de entrega y conciliación</h3>
              <span class="role-chip">Responsable: Bodega y Despacho</span>
            </div>
            <p class="help-text">
              ¿Se entregó todo lo solicitado? <strong>Sí</strong> (todas las líneas coinciden con lo solicitado).
            </p>
            <div class="form-actions">
              <button type="button" id="btn-reconcile-order" class="btn btn-primary">Conciliar pedido, reserva, despacho y entrega</button>
            </div>
          </div>
        `;
      }

      const causeOptsHtml = DIFFERENCE_CAUSES.map(
        (c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`
      ).join("");

      const diffRows = order.lineas
        .map((l, idx) => {
          const diff = l.solicitadas - l.entregadas;
          if (diff === 0) {
            return `
              <tr>
                <td>${escapeHtml(l.presentacion)}</td>
                <td>${l.solicitadas}</td>
                <td>${l.entregadas}</td>
                <td>0</td>
                <td colspan="2" class="muted">Sin diferencia</td>
              </tr>
            `;
          }

          return `
            <tr>
              <td>${escapeHtml(l.presentacion)}</td>
              <td>${l.solicitadas}</td>
              <td>${l.entregadas}</td>
              <td><strong>${diff > 0 ? `-${diff}` : `+${Math.abs(diff)}`}</strong></td>
              <td>
                <select class="diff-cause-select" data-idx="${idx}" aria-label="Causa para ${escapeHtml(
            l.presentacion
          )}">
                  <option value="">-- Seleccionar causa --</option>
                  ${causeOptsHtml}
                </select>
              </td>
              <td>
                <input type="text" class="diff-cause-detail" data-idx="${idx}" placeholder="Detalle (obligatorio si elige Otra)" aria-label="Detalle de causa para ${escapeHtml(
            l.presentacion
          )}" />
              </td>
            </tr>
          `;
        })
        .join("");

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Registro de diferencia y causa por línea (Entrega registrada)</h3>
            <span class="role-chip">Responsable: Bodega y Despacho</span>
          </div>
          <p class="help-text">
            ¿Se entregó todo lo solicitado? <strong>No</strong> (se compara lo entregado contra lo <strong>solicitado</strong>). Selecciona la causa obligatoria para cada línea con diferencia.
          </p>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Presentación</th>
                  <th>Solicitadas</th>
                  <th>Entregadas</th>
                  <th>Diferencia</th>
                  <th>Causa *</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>${diffRows}</tbody>
            </table>
          </div>
          <div class="form-actions">
            <button type="button" id="btn-register-diff" class="btn btn-primary">Registrar diferencia y causa por línea</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "Diferencia registrada") {
      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Conciliación con diferencias (Diferencia registrada)</h3>
            <span class="role-chip">Responsable: Bodega y Despacho</span>
          </div>
          <p class="help-text">
            Las diferencias y causas por línea ya fueron registradas. Procede a conciliar pedido, reserva, despacho y entrega.
          </p>
          <div class="form-actions">
            <button type="button" id="btn-reconcile-diff" class="btn btn-primary">Conciliar pedido, reserva, despacho y entrega</button>
          </div>
        </div>
      `;
    }

    if (order.estado === "Conciliado") {
      const allFull = order.lineas.every((l) => l.entregadas === l.solicitadas);
      const totalDelivered = order.lineas.reduce((acc, l) => acc + l.entregadas, 0);
      const preview = allFull
        ? "Completo"
        : totalDelivered === 0
        ? "Sin entrega"
        : "Parcial";

      return `
        <div class="action-panel">
          <div class="action-panel-header">
            <h3>Actualización de indicadores (Conciliado)</h3>
            <span class="role-chip">Responsable: Analítica</span>
          </div>
          <p class="help-text">
            Resultado calculado según solicitado vs. entregado: <strong>${escapeHtml(
              preview
            )}</strong>. Al confirmar se cerrará el pedido en estado FINAL.
          </p>
          <div class="form-actions">
            <button type="button" id="btn-close-analytics" class="btn btn-primary">Actualizar indicadores y cerrar pedido</button>
          </div>
        </div>
      `;
    }

    return "";
  }

  function renderOrderDetail() {
    const order = getSelectedOrder();
    if (!order) {
      el.orderDetailEmpty.classList.remove("hidden");
      el.orderDetailContent.classList.add("hidden");
      el.orderDetailContent.innerHTML = "";
      return;
    }

    el.orderDetailEmpty.classList.add("hidden");
    el.orderDetailContent.classList.remove("hidden");

    const nowMs = getSimulatedNowMs();
    const corteMs = new Date(order.fechaCorte).getTime();
    const corteExpired = !FINAL_STATES.has(order.estado) && nowMs > corteMs;

    const linesRows =
      order.lineas.length === 0
        ? '<tr><td colspan="6" class="muted">Sin líneas registradas aún.</td></tr>'
        : order.lineas
            .map(
              (l) => `
          <tr>
            <td>${escapeHtml(l.presentacion)}</td>
            <td>${l.solicitadas}</td>
            <td>${l.reservadas}</td>
            <td>${l.despachadas}</td>
            <td>${l.entregadas}</td>
            <td>${escapeHtml(l.causaDiferencia || "—")}</td>
          </tr>
        `
            )
            .join("");

    const historyRows = order.historial
      .slice()
      .reverse()
      .map(
        (h) => `
        <tr>
          <td>${escapeHtml(formatDisplayDate(h.fecha))}</td>
          <td>${escapeHtml(h.perfil)}</td>
          <td>${escapeHtml(h.accion)}</td>
          <td>${escapeHtml(h.estadoAnterior)}</td>
          <td><strong>${escapeHtml(h.estadoNuevo)}</strong></td>
          <td>${escapeHtml(h.observacion || "—")}</td>
        </tr>
      `
      )
      .join("");

    el.orderDetailContent.innerHTML = `
      <div class="detail-header">
        <div>
          <h2>Pedido ${escapeHtml(order.numero)}</h2>
          <p class="muted" style="margin:0;">Tienda: <strong>${escapeHtml(order.tienda)}</strong></p>
        </div>
        <span class="state-badge ${getStateBadgeClass(order.estado)}">${escapeHtml(
      order.estado
    )}</span>
      </div>

      <div class="detail-meta-grid">
        <div class="meta-box">
          <span class="meta-label">Identificación</span>
          <span class="meta-value">${escapeHtml(order.identificacion || "Sin definir")}</span>
        </div>
        <div class="meta-box">
          <span class="meta-label">Canal</span>
          <span class="meta-value">${escapeHtml(order.canal)}</span>
        </div>
        <div class="meta-box">
          <span class="meta-label">Ruta</span>
          <span class="meta-value">${escapeHtml(order.ruta || "Sin asignar")}</span>
        </div>
        <div class="meta-box">
          <span class="meta-label">Fecha y hora de corte</span>
          <span class="meta-value ${corteExpired ? "cutoff-expired" : ""}">
            ${escapeHtml(formatDisplayDate(order.fechaCorte))}
            ${corteExpired ? " (Vencido)" : ""}
          </span>
        </div>
        <div class="meta-box">
          <span class="meta-label">Orden de despacho</span>
          <span class="meta-value">${escapeHtml(order.ordenDespacho || "No emitida")}</span>
        </div>
      </div>

      ${renderDetailActionPanel(order)}

      <h3>Líneas del pedido</h3>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Presentación</th>
              <th>Solicitadas</th>
              <th>Reservadas</th>
              <th>Despachadas</th>
              <th>Entregadas</th>
              <th>Causa diferencia</th>
            </tr>
          </thead>
          <tbody>${linesRows}</tbody>
        </table>
      </div>

      <h3>Historial del pedido</h3>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Fecha (simulada)</th>
              <th>Perfil</th>
              <th>Acción</th>
              <th>Estado anterior</th>
              <th>Estado nuevo</th>
              <th>Observación</th>
            </tr>
          </thead>
          <tbody>${historyRows}</tbody>
        </table>
      </div>
    `;

    // Enlazar eventos dinámicos según estado
    if (order.estado === "Registrado") {
      const editLinesContainer = document.getElementById("edit-order-lines");
      if (order.lineas.length === 0) {
        editLinesContainer.appendChild(createLineRowElement());
      } else {
        order.lineas.forEach((l) => {
          editLinesContainer.appendChild(
            createLineRowElement({
              presentacion: l.presentacion,
              solicitadas: l.solicitadas,
            })
          );
        });
      }

      document.getElementById("btn-add-edit-line").addEventListener("click", () => {
        editLinesContainer.appendChild(createLineRowElement());
      });
      document
        .getElementById("btn-save-edit")
        .addEventListener("click", () => actualizarPedido(order.id));
      document
        .getElementById("btn-validate-order")
        .addEventListener("click", () => validarPedido(order.id));
    } else if (order.estado === "En corrección") {
      const btnCloseUnproc = document.getElementById("btn-close-unprocessed");
      if (btnCloseUnproc) {
        btnCloseUnproc.addEventListener("click", () => cerrarSinProcesar(order.id));
      } else {
        const corrLinesContainer = document.getElementById("corr-order-lines");
        if (order.lineas.length === 0) {
          corrLinesContainer.appendChild(createLineRowElement());
        } else {
          order.lineas.forEach((l) => {
            corrLinesContainer.appendChild(
              createLineRowElement({
                presentacion: l.presentacion,
                solicitadas: l.solicitadas,
              })
            );
          });
        }
        document.getElementById("btn-add-corr-line").addEventListener("click", () => {
          corrLinesContainer.appendChild(createLineRowElement());
        });
        document
          .getElementById("btn-submit-correction")
          .addEventListener("click", () => registrarCorreccion(order.id));
      }
    } else if (order.estado === "En planificación") {
      const btnConfirm = document.getElementById("btn-confirm-reserve");
      const btnShortage = document.getElementById("btn-send-shortage");
      if (btnConfirm) {
        btnConfirm.addEventListener("click", () => confirmarReserva(order.id));
      }
      if (btnShortage) {
        btnShortage.addEventListener("click", () => enviarAEvaluacionFaltante(order.id));
      }
    } else if (order.estado === "Evaluación de faltante") {
      const partialSection = document.getElementById("jefe-partial-section");
      document.querySelectorAll('input[name="jefe-decision"]').forEach((radio) => {
        radio.addEventListener("change", () => {
          if (radio.value === "rechazar" && radio.checked) {
            partialSection.classList.add("hidden");
          } else if (radio.value === "autorizar" && radio.checked) {
            partialSection.classList.remove("hidden");
          }
        });
      });
      document
        .getElementById("btn-evaluate-shortage")
        .addEventListener("click", () => evaluarFaltante(order.id));
    } else if (order.estado === "Parcial autorizado") {
      document
        .getElementById("btn-confirm-partial-reserve")
        .addEventListener("click", () => confirmarReservaParcial(order.id));
    } else if (order.estado === "Sin despacho") {
      document
        .getElementById("btn-reconcile-no-dispatch")
        .addEventListener("click", () => conciliarSinDespacho(order.id));
    } else if (order.estado === "Reservado") {
      document
        .getElementById("btn-dispatch-order")
        .addEventListener("click", () => despacharPedido(order.id));
    } else if (order.estado === "Despachado") {
      document
        .getElementById("btn-register-delivery")
        .addEventListener("click", () => registrarEntrega(order.id));
    } else if (order.estado === "Entrega registrada") {
      const btnConc = document.getElementById("btn-reconcile-order");
      const btnDiff = document.getElementById("btn-register-diff");
      if (btnConc) {
        btnConc.addEventListener("click", () => conciliarPedido(order.id));
      }
      if (btnDiff) {
        btnDiff.addEventListener("click", () => registrarDiferencia(order.id));
      }
    } else if (order.estado === "Diferencia registrada") {
      document
        .getElementById("btn-reconcile-diff")
        .addEventListener("click", () => conciliarConDiferencia(order.id));
    } else if (order.estado === "Conciliado") {
      document
        .getElementById("btn-close-analytics")
        .addEventListener("click", () => cerrarIndicadores(order.id));
    }
  }

  function computeIndicators() {
    const evaluatedOrders = state.orders.filter((o) => EVALUATED_STATES.has(o.estado));
    const inProgressOrders = state.orders.filter((o) => !FINAL_STATES.has(o.estado));
    const unprocessedOrders = state.orders.filter((o) => o.estado === "Sin procesar");

    let evalRequested = 0;
    let evalDelivered = 0;
    let completeOrdersCount = 0;

    for (const o of evaluatedOrders) {
      if (o.estado === "Completo") {
        completeOrdersCount += 1;
      }
      for (const l of o.lineas) {
        evalRequested += Number(l.solicitadas || 0);
        evalDelivered += Number(l.entregadas || 0);
      }
    }

    const fulfillmentText =
      evaluatedOrders.length === 0 || evalRequested === 0
        ? "Sin datos"
        : `${((evalDelivered / evalRequested) * 100).toFixed(1).replace(".", ",")} %`;

    const completeRateText =
      evaluatedOrders.length === 0
        ? "Sin datos"
        : `${((completeOrdersCount / evaluatedOrders.length) * 100).toFixed(1).replace(".", ",")} %`;

    const statusCounts = {};
    for (const st of ALL_STATES_ORDERED) {
      statusCounts[st] = 0;
    }
    for (const o of state.orders) {
      statusCounts[o.estado] = (statusCounts[o.estado] || 0) + 1;
    }

    const causesMap = {};
    for (const o of state.orders) {
      if (o.estado === "Sin procesar") continue;
      for (const l of o.lineas) {
        const undelivered = Math.max(0, Number(l.solicitadas || 0) - Number(l.entregadas || 0));
        if (undelivered > 0 && l.causaDiferencia) {
          causesMap[l.causaDiferencia] =
            (causesMap[l.causaDiferencia] || 0) + undelivered;
        }
      }
    }

    const causesList = Object.entries(causesMap)
      .map(([cause, boxes]) => ({ cause, boxes }))
      .sort((a, b) => b.boxes - a.boxes || a.cause.localeCompare(b.cause));

    return {
      evaluatedCount: evaluatedOrders.length,
      evalRequested,
      evalDelivered,
      completeOrdersCount,
      fulfillmentText,
      completeRateText,
      inProgressCount: inProgressOrders.length,
      unprocessedCount: unprocessedOrders.length,
      statusCounts,
      causesList,
    };
  }

  function renderViewTabs() {
    const isTracking = state.activeView === "tracking";
    el.tabManagement.classList.toggle("active", !isTracking);
    el.tabTracking.classList.toggle("active", isTracking);
    el.tabManagement.setAttribute("aria-selected", String(!isTracking));
    el.tabTracking.setAttribute("aria-selected", String(isTracking));
    el.viewManagement.classList.toggle("hidden", isTracking);
    el.viewTracking.classList.toggle("hidden", !isTracking);
  }

  function renderTrackingAndIndicators() {
    const ind = computeIndicators();

    el.kpiGrid.innerHTML = `
      <div class="kpi-card">
        <span class="kpi-label">Nivel de cumplimiento</span>
        <span class="kpi-value">${escapeHtml(ind.fulfillmentText)}</span>
        <span class="kpi-sub">${
          ind.evaluatedCount === 0
            ? "Solo pedidos Completo, Parcial o Sin entrega"
            : `${ind.evalDelivered} / ${ind.evalRequested} cajas entregadas`
        }</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Pedidos completos</span>
        <span class="kpi-value">${escapeHtml(ind.completeRateText)}</span>
        <span class="kpi-sub">${
          ind.evaluatedCount === 0
            ? "Solo pedidos Completo, Parcial o Sin entrega"
            : `${ind.completeOrdersCount} / ${ind.evaluatedCount} pedidos evaluados`
        }</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Pedidos en curso</span>
        <span class="kpi-value">${ind.inProgressCount}</span>
        <span class="kpi-sub">Pedidos aún no finalizados</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Pedidos Sin procesar</span>
        <span class="kpi-value">${ind.unprocessedCount}</span>
        <span class="kpi-sub">Contados aparte (corte vencido antes de Analítica)</span>
      </div>
    `;

    el.statusCountsBody.innerHTML = ALL_STATES_ORDERED.map((st) => {
      const cat = EVALUATED_STATES.has(st)
        ? "Cerrado en Analítica"
        : st === "Sin procesar"
        ? "Sin procesar (aparte)"
        : "En curso";
      return `
        <tr>
          <td><span class="state-badge ${getStateBadgeClass(st)}">${escapeHtml(st)}</span></td>
          <td class="muted">${escapeHtml(cat)}</td>
          <td><strong>${ind.statusCounts[st] || 0}</strong></td>
        </tr>
      `;
    }).join("");

    if (ind.causesList.length === 0) {
      el.causesSummaryBody.innerHTML =
        '<tr><td colspan="2" class="muted">No hay cajas no entregadas con causa registrada.</td></tr>';
    } else {
      el.causesSummaryBody.innerHTML = ind.causesList
        .map(
          (item) => `
          <tr>
            <td>${escapeHtml(item.cause)}</td>
            <td><strong>${item.boxes}</strong></td>
          </tr>
        `
        )
        .join("");
    }

    // Tabla de seguimiento con búsqueda por número/tienda y filtros por estado y ruta
    const search = el.trackingSearch.value.trim().toLowerCase();
    const stateFilter = el.trackingFilterState.value;
    const routeFilter = el.trackingFilterRoute.value;

    const filtered = state.orders.filter((order) => {
      if (search) {
        const matchNum = order.numero.toLowerCase().includes(search);
        const matchStore = order.tienda.toLowerCase().includes(search);
        if (!matchNum && !matchStore) return false;
      }
      if (stateFilter !== "TODOS" && order.estado !== stateFilter) {
        return false;
      }
      if (routeFilter === "SIN_ASIGNAR") {
        if (order.ruta) return false;
      } else if (routeFilter !== "TODAS" && order.ruta !== routeFilter) {
        return false;
      }
      return true;
    });

    el.trackingMatchCount.textContent = `${filtered.length} pedido${
      filtered.length === 1 ? "" : "s"
    }`;

    if (filtered.length === 0) {
      el.trackingTableBody.innerHTML =
        '<tr><td colspan="10" class="muted">No hay pedidos que coincidan con los filtros actuales.</td></tr>';
      return;
    }

    el.trackingTableBody.innerHTML = filtered
      .map((order) => {
        const totalReq = order.lineas.reduce((s, l) => s + Number(l.solicitadas || 0), 0);
        const totalDisp = order.lineas.reduce((s, l) => s + Number(l.despachadas || 0), 0);
        const totalDeliv = order.lineas.reduce((s, l) => s + Number(l.entregadas || 0), 0);
        return `
          <tr>
            <td><strong>${escapeHtml(order.numero)}</strong></td>
            <td>${escapeHtml(order.tienda)}</td>
            <td>${escapeHtml(order.ruta || "Sin asignar")}</td>
            <td>${escapeHtml(formatDisplayDate(order.fechaCorte))}</td>
            <td>${escapeHtml(order.ordenDespacho || "—")}</td>
            <td>${totalReq}</td>
            <td>${totalDisp}</td>
            <td>${totalDeliv}</td>
            <td><span class="state-badge ${getStateBadgeClass(order.estado)}">${escapeHtml(
          order.estado
        )}</span></td>
            <td>
              <button type="button" class="btn btn-secondary btn-sm btn-open-from-tracking" data-order-id="${escapeHtml(
                order.id
              )}">Ver detalle</button>
            </td>
          </tr>
        `;
      })
      .join("");

    el.trackingTableBody.querySelectorAll(".btn-open-from-tracking").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedOrderId = btn.dataset.orderId;
        state.activeView = "management";
        saveState();
        clearFeedback();
        renderAll();
      });
    });
  }

  function renderAll() {
    renderViewTabs();
    renderProfile();
    renderClock();
    renderStockAndSummary();
    renderOrdersList();
    renderOrderDetail();
    renderTrackingAndIndicators();
  }

  // --- Eventos globales y herramientas de demostración ---

  el.profileSelect.addEventListener("change", () => {
    state.activeProfile = el.profileSelect.value;
    saveState();
    renderProfile();
    clearFeedback();
  });

  el.btnSetClock.addEventListener("click", () => {
    const ms = parseDatetimeLocal(el.clockInput.value);
    if (Number.isNaN(ms)) {
      showFeedback("error", "Ingresa una fecha y hora válida para la hora simulada.");
      return;
    }
    state.simulatedOffsetMs = ms - Date.now();
    saveState();
    renderAll();
    showFeedback(
      "info",
      `Hora simulada actualizada a ${formatDisplayDate(getSimulatedNowMs())}.`
    );
  });

  el.btnAddHour.addEventListener("click", () => {
    state.simulatedOffsetMs = (Number(state.simulatedOffsetMs) || 0) + 60 * 60 * 1000;
    saveState();
    renderAll();
    showFeedback(
      "info",
      `Hora simulada adelantada +1 hora (${formatDisplayDate(getSimulatedNowMs())}).`
    );
  });

  el.btnAddDay.addEventListener("click", () => {
    state.simulatedOffsetMs = (Number(state.simulatedOffsetMs) || 0) + 24 * 60 * 60 * 1000;
    saveState();
    renderAll();
    showFeedback(
      "info",
      `Hora simulada adelantada +1 día (${formatDisplayDate(getSimulatedNowMs())}).`
    );
  });

  el.btnResetClock.addEventListener("click", () => {
    state.simulatedOffsetMs = 0;
    saveState();
    renderAll();
    showFeedback(
      "info",
      `Hora simulada restablecida al reloj real (${formatDisplayDate(getSimulatedNowMs())}).`
    );
  });

  el.btnResetDemo.addEventListener("click", () => {
    const confirmed = window.confirm(
      "¿Deseas reiniciar la demostración? Se eliminarán todos los pedidos y se restablecerán el stock inicial y la hora simulada."
    );
    if (!confirmed) return;

    state = createInitialState();
    saveState();
    resetNewOrderForm();
    el.trackingSearch.value = "";
    el.trackingFilterState.value = "TODOS";
    el.trackingFilterRoute.value = "TODAS";
    renderAll();
    showFeedback("info", "Demostración reiniciada a los valores iniciales.");
  });

  el.tabManagement.addEventListener("click", () => {
    state.activeView = "management";
    saveState();
    renderViewTabs();
  });

  el.tabTracking.addEventListener("click", () => {
    state.activeView = "tracking";
    saveState();
    renderAll();
  });

  el.trackingSearch.addEventListener("input", renderTrackingAndIndicators);
  el.trackingFilterState.addEventListener("change", renderTrackingAndIndicators);
  el.trackingFilterRoute.addEventListener("change", renderTrackingAndIndicators);
  el.btnClearTrackingFilters.addEventListener("click", () => {
    el.trackingSearch.value = "";
    el.trackingFilterState.value = "TODOS";
    el.trackingFilterRoute.value = "TODAS";
    renderTrackingAndIndicators();
  });

  el.btnAddNewLine.addEventListener("click", () => {
    el.newOrderLines.appendChild(createLineRowElement());
  });

  el.newOrderForm.addEventListener("submit", registrarPedido);
  el.filterState.addEventListener("change", renderOrdersList);

  // Inicialización
  resetNewOrderForm();
  renderAll();
})();
