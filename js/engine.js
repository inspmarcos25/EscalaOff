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

  /** sched = { firstEmbark: Date, work: number, off: number } */
  function getDayStatus(date, sched) {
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

  /** Resumo do ciclo atual: status de hoje e distâncias (em dias) até os próximos marcos. */
  function cycleSummary(today, sched) {
    const info = getDayStatus(today, sched);
    const cycleLen = sched.work + sched.off;
    const daysToEmbark = cycleLen - info.pos;
    const daysToHotel = cycleLen - 1 - info.pos;
    const daysToDisembark = info.type === 'EMBARCADO' ? sched.work - info.pos : daysToEmbark + sched.work;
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

  /** Contagem de dias por status em um mês. */
  function monthStats(year, month, sched) {
    const stats = { EMBARCADO: 0, FOLGA: 0, HOTEL: 0 };
    const days = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= days; d++) {
      stats[getDayStatus(new Date(year, month, d), sched).type]++;
    }
    return stats;
  }

  /** Marcos (embarque, desembarque, hotel) dentro de um intervalo. */
  function milestones(start, days, sched) {
    const out = [];
    for (let i = 0; i < days; i++) {
      const d = addDays(start, i);
      const st = getDayStatus(d, sched);
      if (st.pos === 0) out.push({ date: d, type: 'EMBARQUE' });
      else if (st.pos === sched.work) out.push({ date: d, type: 'DESEMBARQUE' });
      else if (st.type === 'HOTEL') out.push({ date: d, type: 'HOTEL' });
    }
    return out;
  }

  /** Intervalos em que todas as escalas informadas estão de FOLGA ao mesmo tempo. */
  function commonOffRanges(start, days, scheds) {
    const ranges = [];
    let cur = null;
    for (let i = 0; i < days; i++) {
      const d = addDays(start, i);
      const ok = scheds.every((s) => getDayStatus(d, s).type === 'FOLGA');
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
