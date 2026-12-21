// Difusión: two-step submission to the association's Apps Script web app (address, then emailed code
// plus the full form) and the newsletter box. Protocol: POST text/plain JSON {accion, ...} → {ok, error?}.
(() => {
  const MAX = 10 * 1024 * 1024;
  const TIPOS = ["application/pdf", "image/jpeg", "image/png"];

  const post = async (url, payload) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
    return r.json();
  };
  const say = (el, text, state = "") => { el.dataset.state = state; el.textContent = text; };
  const fill = (root, correo) => root.querySelectorAll("[data-plantilla]").forEach((p) => {
    p.textContent = p.dataset.plantilla.replace("{correo}", correo);
  });
  const base64 = (file) => new Promise((ok, fail) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(",")[1]);
    fr.onerror = fail;
    fr.readAsDataURL(file);
  });

  const box = document.getElementById("dform");
  if (box) {
    const d = box.dataset;
    const f1 = box.querySelector(".dform__state--formulario");
    const f2 = box.querySelector(".dform__state--codigo");
    const s1 = f1.querySelector(".cform__status");
    const s2 = f2.querySelector(".cform__status");
    const file = f1.querySelector("input[type=file]");
    const fname = f1.querySelector(".dform__filename");
    let correo = "";
    let campos = null;

    const error = (code) => ({ codigo: d.errCodigo, caducado: d.errCaducado, limite: d.errLimite, archivo: d.errArchivo }[code] || d.errGeneral);
    const fileOk = () => !file.files.length || (TIPOS.includes(file.files[0].type) && file.files[0].size <= MAX);
    const show = (estado) => {
      box.dataset.estado = estado;
      fill(box, correo);
      const h = box.querySelector(`.dform__state--${estado} h3`);
      if (h) h.focus();
    };
    const pedirCodigo = () => post(d.accion, { accion: "codigo", correo });

    file.addEventListener("change", () => {
      fname.textContent = file.files.length ? file.files[0].name : fname.dataset.vacio;
      if (!fileOk()) say(s1, d.errArchivo, "error");
      else if (s1.dataset.state === "error") say(s1, "");
    });

    f1.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (f1.elements.web.value) return;
      f1.querySelectorAll("input[type=text], input[type=email], input[type=url], textarea").forEach((el) => { el.value = el.value.trim(); });
      if (!f1.reportValidity()) return;
      if (!fileOk()) { say(s1, d.errArchivo, "error"); return; }
      if (!d.accion) { say(s1, d.errGeneral, "error"); return; }
      const btn = f1.querySelector(".cform__send");
      btn.disabled = true;
      say(s1, d.enviando);
      correo = f1.elements.correo.value;
      campos = {};
      for (const el of f1.querySelectorAll("[name]")) {
        if (el.name === "web" || el.type === "file") continue;
        campos[el.name] = el.type === "checkbox" ? el.checked : el.value;
      }
      try {
        const r = await pedirCodigo();
        if (r.ok) { say(s1, ""); show("codigo"); }
        else say(s1, error(r.error), "error");
      } catch { say(s1, d.errGeneral, "error"); }
      finally { btn.disabled = false; }
    });

    f2.addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = f2.elements.codigo;
      code.value = code.value.replace(/\D/g, "");
      if (!f2.reportValidity()) return;
      const btn = f2.querySelector(".cform__send");
      btn.disabled = true;
      say(s2, d.enviando);
      try {
        const archivo = file.files.length
          ? { nombre: file.files[0].name, tipo: file.files[0].type, datos: await base64(file.files[0]) }
          : null;
        const r = await post(d.accion, { accion: "enviar", correo, codigo: code.value, campos, archivo });
        if (r.ok) { f1.reset(); fname.textContent = fname.dataset.vacio; say(s2, ""); show("enviado"); }
        else say(s2, error(r.error), "error");
      } catch { say(s2, d.errGeneral, "error"); }
      finally { btn.disabled = false; }
    });

    f2.querySelector(".dform__again").addEventListener("click", async () => {
      say(s2, d.enviando);
      try {
        const r = await pedirCodigo();
        say(s2, r.ok ? d.reenviado : error(r.error), r.ok ? "ok" : "error");
      } catch { say(s2, d.errGeneral, "error"); }
    });
  }

  const dd = document.getElementById("ddec");
  if (dd) {
    const k = dd.dataset;
    const q = Object.fromEntries(["p", "a", "d", "t"].map((n) => [n, new URLSearchParams(location.search).get(n) || ""]));
    const h = dd.querySelector(".ddec__title");
    const texto = dd.querySelector(".ddec__texto");
    const detalle = dd.querySelector(".ddec__detalle");
    const ok = dd.querySelector(".ddec__ok");
    const st = dd.querySelector(".cform__status");
    const rellenar = (plantilla, r) => (plantilla || "").replace(/\{(\w+)\}/g, (_, n) => r[n] ?? "");
    const mostrar = (estado, titulo, cuerpo, extra = "") => {
      dd.dataset.estado = estado;
      h.textContent = titulo;
      texto.textContent = cuerpo;
      detalle.textContent = extra;
      h.focus();
    };
    const resultado = (r) => {
      if (!r.ok) {
        const e = r.error === "fila" ? "fila" : "enlace";
        mostrar("fin", k[e + "Titulo"], k[e + "Texto"]);
      } else if (r.pendiente) {
        mostrar("confirmar", k[r.accion + "Titulo"], rellenar(k[r.accion + "Texto"], r));
      } else if (r.hecho) {
        mostrar("fin", k[r.estado + "Titulo"], rellenar(k[r.estado + "Texto"], r));
      } else {
        mostrar("fin", k.yaTitulo, rellenar(k.yaTexto, r), r.por && r.el ? rellenar(k.yaDetalle, r) : "");
      }
    };
    if (!q.p || !q.t || !k.accion) resultado({ ok: false, error: "enlace" });
    else post(k.accion, { accion: "propuesta", ...q }).then(resultado, () => resultado({ ok: false, error: "enlace" }));
    ok.addEventListener("click", async () => {
      ok.disabled = true;
      say(st, k.guardando);
      try {
        const r = await post(k.accion, { accion: "decidir", ...q });
        say(st, "");
        resultado(r);
      } catch {
        say(st, k.error, "error");
      } finally {
        ok.disabled = false;
      }
    });
  }

  const bf = document.getElementById("bform");
  if (bf) {
    const st = bf.querySelector(".cform__status");
    if (new URLSearchParams(location.search).get("suscripcion") === "confirmada") {
      say(st, bf.dataset.confirmado, "ok");
      bf.scrollIntoView({ block: "center" });
    }
    bf.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (bf.elements.web.value) return;
      const c = bf.elements.correo;
      c.value = c.value.trim();
      if (!bf.reportValidity()) return;
      if (!bf.dataset.accion) { say(st, bf.dataset.error, "error"); return; }
      const btn = bf.querySelector(".cform__send");
      btn.disabled = true;
      say(st, bf.dataset.enviando);
      try {
        const r = await post(bf.dataset.accion, { accion: "suscribir", correo: c.value });
        if (r.ok) { bf.reset(); say(st, bf.dataset.enviado, "ok"); }
        else say(st, bf.dataset.error, "error");
      } catch { say(st, bf.dataset.error, "error"); }
      finally { btn.disabled = false; }
    });
  }
})();
