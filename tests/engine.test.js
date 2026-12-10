// Execute com: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');

const sched = { firstEmbark: new Date(2026, 11, 2), work: 14, off: 14 };

test('dia do embarque é EMBARCADO dia 1', () => {
  const s = E.getDayStatus(new Date(2026, 11, 2), sched);
  assert.equal(s.type, 'EMBARCADO');
  assert.equal(s.dayInPhase, 1);
});

test('10/12/2026 é o 9º dia embarcado', () => {
  const s = E.getDayStatus(new Date(2026, 11, 10), sched);
  assert.deepEqual([s.type, s.dayInPhase], ['EMBARCADO', 9]);
});

test('dia do desembarque já é o 1º dia de folga', () => {
  const s = E.getDayStatus(new Date(2026, 11, 16), sched);
  assert.deepEqual([s.type, s.dayInPhase], ['FOLGA', 1]);
});

test('véspera do embarque é HOTEL e o ciclo recomeça', () => {
  assert.equal(E.getDayStatus(new Date(2026, 11, 29), sched).type, 'HOTEL');
  const next = E.getDayStatus(new Date(2026, 11, 30), sched);
  assert.deepEqual([next.type, next.pos], ['EMBARCADO', 0]);
});

test('datas anteriores à referência projetam para trás', () => {
  assert.equal(E.getDayStatus(new Date(2026, 11, 1), sched).type, 'HOTEL');
  assert.equal(E.getDayStatus(new Date(2026, 10, 4), sched).type, 'EMBARCADO');
});

test('cycleSummary calcula os marcos a partir de hoje', () => {
  const s = E.cycleSummary(new Date(2026, 11, 10), sched);
  assert.equal(s.daysToDisembark, 6);
  assert.equal(E.formatBR(s.disembarkDate), '16/12/2026');
  assert.equal(E.formatBR(s.hotelDate), '29/12/2026');
  assert.equal(E.formatBR(s.embarkDate), '30/12/2026');
});

test('cycleSummary em folga e no hotel', () => {
  const folga = E.cycleSummary(new Date(2026, 11, 20), sched);
  assert.equal(folga.info.type, 'FOLGA');
  assert.equal(E.formatBR(folga.embarkDate), '30/12/2026');
  const hotel = E.cycleSummary(new Date(2026, 11, 29), sched);
  assert.equal(hotel.daysToEmbark, 1);
  assert.equal(hotel.daysToHotel, 0);
});

test('atravessa horário de verão / anos sem erro de arredondamento', () => {
  const s = { firstEmbark: new Date(2018, 10, 4), work: 21, off: 21 };
  assert.equal(E.diffDays(new Date(2018, 10, 3), new Date(2018, 10, 5)), 2);
  assert.equal(E.getDayStatus(E.addDays(s.firstEmbark, 42 * 30), s).pos, 0);
});

test('Páscoa e feriados móveis', () => {
  assert.equal(E.toISO(E.easter(2026)), '2026-04-05');
  assert.equal(E.toISO(E.easter(2027)), '2027-03-28');
  const names = E.holidays(2026).map((h) => `${E.toISO(h.date)} ${h.name}`);
  assert.ok(names.includes('2026-04-03 Sexta-feira Santa'));
  assert.ok(names.includes('2026-02-17 Carnaval'));
  assert.ok(names.includes('2026-06-04 Corpus Christi'));
  assert.equal(E.holidayOn(new Date(2026, 11, 25)).name, 'Natal');
});

test('monthStats soma todos os dias do mês', () => {
  const st = E.monthStats(2026, 11, sched);
  assert.equal(st.EMBARCADO + st.FOLGA + st.HOTEL, 31);
  assert.equal(st.HOTEL, 2); // 01/12 e 29/12
});

test('folgas em comum', () => {
  const other = { firstEmbark: new Date(2026, 11, 9), work: 14, off: 14 };
  const r = E.commonOffRanges(new Date(2026, 11, 10), 30, [sched, other]);
  assert.equal(E.toISO(r[0].start), '2026-12-23');
  assert.equal(E.toISO(r[0].end), '2026-12-28');
  assert.equal(r[0].days, 6);
});

test('ICS válido com eventos de dia inteiro', () => {
  const ics = E.buildICS(sched, { from: new Date(2026, 11, 10), days: 28, label: 'P-74', now: new Date(Date.UTC(2026, 11, 10)) });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261202\r\nDTEND;VALUE=DATE:20261216\r\nSUMMARY:Embarcado — P-74/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261216\r\nDTEND;VALUE=DATE:20261229\r\nSUMMARY:Folga/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261229\r\nDTEND;VALUE=DATE:20261230\r\nSUMMARY:Hotel/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 6);
});
