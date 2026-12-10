/*
 * EscalaOff — motor de cálculo da escala offshore.
 *
 * Regras (ciclo = dias embarcado + dias de folga):
 *  - posição 0 .. work-1           → EMBARCADO (posição 0 é o dia do embarque)
 *  - posição work                  → FOLGA (o dia do desembarque já é o 1º dia de folga)
 *  - posição work .. work+off-2    → FOLGA
 *  - posição work+off-1            → HOTEL (véspera do próximo embarque)
 *
 * Funciona no navegador (window.Engine) e no Node (module.exports) para testes.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MS_DAY = 86400000;
  const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const WEEKDAYS_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  const pad = (n) => String(n).padStart(2, '0');

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function parseISO(str) {
    const [y, m, d] = String(str).split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function toISO(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function addDays(date, days) {
    const d = startOfDay(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  function diffDays(a, b) {
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / MS_DAY);
  }

  function formatBR(date) {
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  }

  function formatShort(date) {
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
  }

  /**
   * sched = { firstEmbark: Date, work: number, off: number, adjust?: [{ start: Date, end: Date, type }] }
   * adjust (opcional) são ajustes manuais que valem por cima do ciclo, do dia `start` ao dia `end` (inclusive):
   *   DOBRA  → trabalha embarcado num dia que seria de folga/hotel
   *   FERIAS → férias (conta como dia livre)
   *   FOLGA  → folga num dia que seria embarcado (ex.: desembarque antecipado)
   */
  function baseStatus(date, sched) {
    const { work, off } = sched;
    const cycleLen = work + off;
    const delta = diffDays(sched.firstEmbark, date);
    const pos = ((delta % cycleLen) + cycleLen) % cycleLen;
    if (pos < work) {
      return { type: 'EMBARCADO', dayInPhase: pos + 1, phaseTotal: work, pos };
    }
    if (pos === cycleLen - 1) {
      return { type: 'HOTEL', dayInPhase: 1, phaseTotal: 1, pos };
    }
    return { type: 'FOLGA', dayInPhase: pos - work + 1, phaseTotal: off, pos };
  }

  const hasAdjust = (sched) => !!(sched.adjust && sched.adjust.length);

  function overrideOn(date, sched) {
    if (!hasAdjust(sched)) return null;
    const t = startOfDay(date).getTime();
    let hit = null;
    for (const a of sched.adjust) if (t >= a.start.getTime() && t <= a.end.getTime()) hit = a; // o último cadastrado vale
    return hit;
  }

  function overriddenStatus(date, sched) {
    const b = baseStatus(date, sched);
    const o = overrideOn(date, sched);
    if (!o) return b;
    if (o.type === 'DOBRA') return Object.assign(b, { type: 'EMBARCADO', dobra: true, adjusted: true, base: baseStatus(date, sched).type });
    if (o.type === 'FERIAS') return Object.assign(b, { type: 'FERIAS', adjusted: true });
    if (o.type === 'FOLGA') return Object.assign(b, { type: 'FOLGA', extra: true, adjusted: true });
    return b;
  }

  function rawStatus(date, sched) {
    const st = overriddenStatus(date, sched);
    // Só é "hotel" se o dia seguinte for mesmo de embarque (férias ou folga extra cancelam o hotel).
    if (st.type === 'HOTEL' && hasAdjust(sched) && overriddenStatus(addDays(date, 1), sched).type !== 'EMBARCADO') {
      return Object.assign(st, { type: 'FOLGA', adjusted: true });
    }
    return st;
  }

  const isOffType = (t) => t === 'FOLGA' || t === 'FERIAS' || t === 'HOTEL';

  function getDayStatus(date, sched) {
    const st = rawStatus(date, sched);
    if (!hasAdjust(sched)) return st;
    // Com ajustes, "dia X de Y" é contado no período real (embarcado ou livre) em volta da data.
    if (st.type === 'HOTEL') return Object.assign(st, { dayInPhase: 1, phaseTotal: 1 });
    const embarked = st.type === 'EMBARCADO';
    const same = (d) => { const ty = rawStatus(d, sched).type; return embarked ? ty === 'EMBARCADO' : isOffType(ty); };
    let back = 0;
    while (back < 400 && same(addDays(date, -(back + 1)))) back++;
    let fwd = 0;
    while (fwd < 400 && same(addDays(date, fwd + 1))) fwd++;
    return Object.assign(st, { dayInPhase: back + 1, phaseTotal: back + fwd + 1 });
  }

  /** Resumo do ciclo atual: status de hoje e distâncias (em dias) até os próximos marcos. */
  function cycleSummary(today, sched) {
    const info = getDayStatus(today, sched);
    const cycleLen = sched.work + sched.off;
    let daysToEmbark, daysToHotel, daysToDisembark;
    if (!hasAdjust(sched)) {
      daysToEmbark = cycleLen - info.pos;
      daysToHotel = cycleLen - 1 - info.pos;
      daysToDisembark = info.type === 'EMBARCADO' ? sched.work - info.pos : daysToEmbark + sched.work;
    } else {
      const LIMIT = cycleLen * 4 + 800;
      const emb = (i) => rawStatus(addDays(today, i), sched).type === 'EMBARCADO';
      const find = (from, fn) => { for (let i = from; i < LIMIT; i++) if (fn(i)) return i; return LIMIT; };
      daysToEmbark = find(1, (i) => emb(i) && !emb(i - 1));
      daysToDisembark = find(1, (i) => !emb(i) && emb(i - 1));
      daysToHotel = find(0, (i) => rawStatus(addDays(today, i), sched).type === 'HOTEL');
    }
    return {
      info,
      cycleLen,
      daysToEmbark,
      daysToHotel,
      daysToDisembark,
      embarkDate: addDays(today, daysToEmbark),
      hotelDate: addDays(today, daysToHotel),
      disembarkDate: addDays(today, daysToDisembark),
    };
  }

  /** Domingo de Páscoa (algoritmo gregoriano anônimo / Meeus). */
  function easter(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }

  const holidayCache = {};

  /** Feriados nacionais (e pontos facultativos de Carnaval) — retorna lista ordenada. */
  function holidays(year) {
    if (holidayCache[year]) return holidayCache[year];
    const e = easter(year);
    const list = [
      { date: new Date(year, 0, 1), name: 'Confraternização Universal' },
      { date: addDays(e, -48), name: 'Carnaval', optional: true },
      { date: addDays(e, -47), name: 'Carnaval', optional: true },
      { date: addDays(e, -2), name: 'Sexta-feira Santa' },
      { date: new Date(year, 3, 21), name: 'Tiradentes' },
      { date: new Date(year, 4, 1), name: 'Dia do Trabalho' },
      { date: addDays(e, 60), name: 'Corpus Christi', optional: true },
      { date: new Date(year, 8, 7), name: 'Independência do Brasil' },
      { date: new Date(year, 9, 12), name: 'Nossa Senhora Aparecida' },
      { date: new Date(year, 10, 2), name: 'Finados' },
      { date: new Date(year, 10, 15), name: 'Proclamação da República' },
      { date: new Date(year, 10, 20), name: 'Consciência Negra' },
      { date: new Date(year, 11, 25), name: 'Natal' },
    ].sort((x, y) => x.date - y.date);
    holidayCache[year] = list;
    return list;
  }

  function holidayOn(date) {
    const iso = toISO(date);
    return holidays(date.getFullYear()).find((h) => toISO(h.date) === iso) || null;
  }

  function holidaysBetween(start, days) {
    const end = addDays(start, days);
    const out = [];
    for (let y = start.getFullYear(); y <= end.getFullYear(); y++) {
      holidays(y).forEach((h) => {
        if (h.date >= startOfDay(start) && h.date < end) out.push(h);
      });
    }
    return out;
  }

  /** Contagem de dias por status em um mês (DOBRA conta também como EMBARCADO). */
  function monthStats(year, month, sched) {
    const stats = { EMBARCADO: 0, FOLGA: 0, HOTEL: 0, FERIAS: 0, DOBRA: 0 };
    const days = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= days; d++) {
      const st = rawStatus(new Date(year, month, d), sched);
      stats[st.type]++;
      if (st.dobra) stats.DOBRA++;
    }
    return stats;
  }

  /** Marcos (embarque, desembarque, hotel) dentro de um intervalo, pelas mudanças reais de status. */
  function milestones(start, days, sched) {
    const out = [];
    let prev = rawStatus(addDays(start, -1), sched).type === 'EMBARCADO';
    for (let i = 0; i < days; i++) {
      const d = addDays(start, i);
      const st = rawStatus(d, sched);
      const emb = st.type === 'EMBARCADO';
      if (emb && !prev) out.push({ date: d, type: 'EMBARQUE' });
      else if (!emb && prev) out.push({ date: d, type: 'DESEMBARQUE' });
      else if (st.type === 'HOTEL') out.push({ date: d, type: 'HOTEL' });
      prev = emb;
    }
    return out;
  }

  /** Intervalos em que todas as escalas informadas estão livres (folga ou férias) ao mesmo tempo. */
  function commonOffRanges(start, days, scheds) {
    const ranges = [];
    let cur = null;
    for (let i = 0; i < days; i++) {
      const d = addDays(start, i);
      const ok = scheds.every((s) => { const t = rawStatus(d, s).type; return t === 'FOLGA' || t === 'FERIAS'; });
      if (ok) {
        if (!cur) cur = { start: d, end: d, days: 0 };
        cur.end = d;
        cur.days++;
      } else if (cur) {
        ranges.push(cur);
        cur = null;
      }
    }
    if (cur) ranges.push(cur);
    return ranges;
  }

  // ---------- ICS (iCalendar) ----------

  const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;

  function icsEscape(text) {
    return String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  function utcStamp(date) {
    return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  }

  /**
   * Gera um calendário .ics com eventos de dia inteiro (embarcado, folga, hotel)
   * a partir do início do ciclo atual, cobrindo `days` dias.
   */
  function buildICS(sched, opts) {
    const options = Object.assign({ from: new Date(), days: 365, label: '', now: new Date() }, opts);
    const { work, off } = sched;
    const cycleLen = work + off;
    const from = startOfDay(options.from);
    const until = addDays(from, options.days);
    const stamp = utcStamp(options.now);
    const suffix = options.label ? ` — ${options.label}` : '';

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//EscalaOff//Escala Offshore//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Escala Offshore',
    ];

    const event = (kind, start, endExclusive, summary) => {
      lines.push(
        'BEGIN:VEVENT',
        `UID:${ymd(start)}-${kind}@escalaoff`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${ymd(start)}`,
        `DTEND;VALUE=DATE:${ymd(endExclusive)}`,
        `SUMMARY:${icsEscape(summary)}`,
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      );
    };

    if (hasAdjust(sched)) {
      // Com ajustes: um evento por sequência de dias com o mesmo status.
      const NAMES = { EMBARCADO: `Embarcado${suffix}`, FOLGA: 'Folga', HOTEL: 'Hotel (pré-embarque)', FERIAS: 'Férias' };
      const kind = (d) => { const st = rawStatus(d, sched); return st.dobra ? 'DOBRA' : st.type; };
      let runStart = from;
      while (kind(addDays(runStart, -1)) === kind(from) && diffDays(runStart, from) < 400) runStart = addDays(runStart, -1);
      let d = runStart;
      while (d < until) {
        const k = kind(d);
        let e = addDays(d, 1);
        while (kind(e) === k && diffDays(d, e) < 400) e = addDays(e, 1);
        event(k.toLowerCase(), d, e, k === 'DOBRA' ? `Dobra (embarcado)${suffix}` : NAMES[k]);
        d = e;
      }
      lines.push('END:VCALENDAR');
      return lines.join('\r\n') + '\r\n';
    }
    let cycleStart = addDays(from, -getDayStatus(from, sched).pos);
    while (cycleStart < until) {
      event('embarcado', cycleStart, addDays(cycleStart, work), `Embarcado${suffix}`);
      if (off > 1) event('folga', addDays(cycleStart, work), addDays(cycleStart, cycleLen - 1), 'Folga');
      event('hotel', addDays(cycleStart, cycleLen - 1), addDays(cycleStart, cycleLen), 'Hotel (pré-embarque)');
      cycleStart = addDays(cycleStart, cycleLen);
    }

    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  /** Um evento de dia inteiro (.ics), ex.: folga em comum. `end` é o último dia (inclusivo). */
  function buildEventICS(start, end, summary, now) {
    const stamp = utcStamp(now || new Date());
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EscalaOff//Escala Offshore//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${ymd(start)}-${ymd(end)}-comum@escalaoff`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(start)}`,
      `DTEND;VALUE=DATE:${ymd(addDays(end, 1))}`,
      `SUMMARY:${icsEscape(summary)}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n') + '\r\n';
  }

  return {
    buildEventICS,
    MONTHS,
    MONTHS_SHORT,
    WEEKDAYS_SHORT,
    startOfDay,
    parseISO,
    toISO,
    addDays,
    diffDays,
    formatBR,
    formatShort,
    getDayStatus,
    cycleSummary,
    easter,
    holidays,
    holidayOn,
    holidaysBetween,
    monthStats,
    milestones,
    commonOffRanges,
    buildICS,
  };
});
