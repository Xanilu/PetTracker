// Einfache Tests für die Rechenlogik: node tests/logic.test.js
const L = require('../web/logic.js');
let fails = 0;
const eq = (a, b, m) => {
  const ok = typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-6 : Object.is(a, b);
  console.log((ok ? 'OK   ' : 'FAIL ') + m + (ok ? '' : ` (erwartet ${b}, bekommen ${a})`));
  if (!ok) fails++;
};
const H = 3600000, t0 = new Date(2026, 11, 1, 18, 0).getTime();

const S = L.migrate({ pets: [{ id: 'a', name: 'A', source: 'shop', price: 100 }, { id: 'f', name: 'Fox', source: 'box', boxId: 'b', chance: 0.01 }, { id: 'c', name: 'Cat', source: 'box', boxId: 'b', chance: 0.5 }],
  boxes: [{ id: 'b', name: 'Box', price: 10 }], profiles: [L.newProfile('Test', '#fff')], settings: { target: 21 } });
const P = S.profiles[0];

// Sessions: Käufe in der Session werden aus dem Gewinn herausgerechnet
P.sessions.push({ id: 's1', startTs: t0, endTs: t0 + 2 * H, startMoney: 1000, endMoney: 1500, points: [] });
L.addPurchase(P, 'a', 3, 100, t0 + H);                       // 300 mitten in der Session
let st = L.sessionStats(P, P.sessions[0], t0 + 3 * H);
eq(st.gain, 800, 'Gewinn = Ende − Start + Käufe (500 + 300)');
eq(st.perHour, 400, '€ pro Stunde');
eq(L.currentMoney(P), 1500, 'Geld nach Session = Endgeld');
L.addPurchase(P, 'a', 1, 100, t0 + 3 * H);                   // nach der Session
eq(L.currentMoney(P), 1400, 'Kauf nach der Session wird abgezogen');

// Käufe genau zwischen zwei Sessions zählen nur einmal
eq(L.sessionStats(P, { id: 'x', startTs: t0 + 3 * H, endTs: t0 + 4 * H, startMoney: 1400, endMoney: 1600 }, t0 + 5 * H).spent, 100, 'Kauf genau zum Start einer freistehenden Session zählt dazu');
P.sessions.push({ id: 's2', startTs: t0 + 2 * H, endTs: t0 + 4 * H, startMoney: 1400, endMoney: 1600, points: [] });   // beginnt genau, wenn s1 endet
L.addPurchase(P, 'a', 2, 100, t0 + 2 * H);                                                                                // Kauf genau dazwischen
eq(L.sessionStats(P, P.sessions[1], t0 + 5 * H).spent, 100, 'Folge-Session zählt nur ihren eigenen Kauf (nicht den vom Übergang)');
eq(L.sessionStats(P, P.sessions[0], t0 + 5 * H).spent, 500, 'Kauf zwischen zwei Sessions gehört zur Vorgänger-Session');

// Boxen-Mathe
const one = [{ k: 1, p: 0.5 }];
eq(Math.round(L.expBoxes(one) * 1000) / 1000, 2, 'Erwartete Boxen für 1 Treffer bei 50 % = 2');
eq(L.jointProb(1, one), 0.5, 'Wahrscheinlichkeit nach 1 Box = 50 %');
const fox = [{ k: 21, p: 0.01 }];
const e = L.expBoxes(fox); eq(Math.abs(e - 2100) < 5 ? 1 : 0, 1, 'Fox 21× bei 1 % ≈ 2100 Boxen (' + e.toFixed(1) + ')');
eq(L.boxesForConf(fox, 0.9) > 2500 && L.boxesForConf(fox, 0.9) < 2800 ? 1 : 0, 1, '90 % Sicherheit ≈ 2700 Boxen');

// Inventar: Neon/Mega-Helfer, gleiches Item wird zusammengeführt
L.invAdd(P, { cat: 'pet', name: 'Owl', variant: 'normal', qty: 5 }); L.invAdd(P, { cat: 'pet', name: 'owl', variant: 'normal', qty: 3 });
const f = L.fusion(P)[0]; eq(f.normal, 8, 'Inventar fasst gleiche Pets zusammen'); eq(f.canNeon, 2, '8 Pets → 2 Neon möglich');
const ageProfile = L.newProfile('Age', '#fff');
L.invAdd(ageProfile, { cat: 'pet', name: 'Owl', variant: 'normal', rarity: 'Rare', age: 'Teen', qty: 1 });
L.invAdd(ageProfile, { cat: 'pet', name: 'Owl', variant: 'normal', rarity: 'Rare', age: 'Full Grown', qty: 1 });
eq(ageProfile.inventory.length, 2, 'Pets mit verschiedenen Wachstumsaltern bleiben unterscheidbar');

// Zustand & Migration
const old = L.migrate({ profiles: [{ id: 'x', name: 'Alt', color: '#fff', sessions: [], purchases: [] }], pets: [], boxes: [{ id: 'b', name: 'B', price: 1 }] });
eq(old.meta.onboarded ? 1 : 0, 1, 'Alte Daten gelten als eingerichtet'); eq(old.profiles[0].features.sessions ? 1 : 0, 1, 'Alte Profile bekommen alle Funktionen');
eq(L.migrate(L.blankState('en')).meta.onboarded ? 1 : 0, 0, 'Neuer Zustand startet mit Einrichtung');

const ocrProfile = L.newProfile('OCR', '#fff');
const ocrSession = { id: 'ocr', startTs: t0, endTs: null, startMoney: 500, points: [] };
eq(L.addOCRCheckpoint(ocrProfile, ocrSession, 550, 500, t0 + 1000), 50, 'OCR-Guthabenanstieg wird als Bucks-Zwischenstand erfasst');
eq(ocrProfile.purchases.length, 0, 'OCR-Guthabenanstieg erzeugt keinen Kauf');
eq(L.addOCRCheckpoint(ocrProfile, ocrSession, 525, 550, t0 + 2000), -25, 'OCR-Guthabenabnahme wird als negativer Delta erkannt');
eq(ocrProfile.purchases[0].item === 'other:OCR-Kauf' ? 1 : 0, 1, 'OCR-Abnahme wird als generischer Kauf protokolliert');
eq(L.sessionStats(ocrProfile, ocrSession, t0 + 3 * H).gain, 50, 'OCR-Kauf bleibt bei der Session-Gewinnberechnung kostenneutral');

const manualOCRProfile = L.newProfile('Manueller OCR-Kauf', '#fff');
const manualOCRSession = { id: 'manual-ocr', startTs: t0, endTs: null, startMoney: 500, points: [] };
L.addOCRCheckpoint(manualOCRProfile, manualOCRSession, 500, 500, t0 + 1000, t0);
L.addPurchase(manualOCRProfile, 'box:b', 1, 50, t0 + 1500);
eq(L.addOCRCheckpoint(manualOCRProfile, manualOCRSession, 450, 500, t0 + 2000, t0 + 1000), 0, 'Manueller Kauf wird von der OCR-Abnahme abgezogen');
eq(manualOCRProfile.purchases.length, 1, 'OCR erzeugt keine Doppelbuchung für manuellen Kauf');
eq(L.sessionStats(manualOCRProfile, manualOCRSession, t0 + 3 * H).gain, 0, 'Manueller OCR-Kauf bleibt in der Session-Gewinnberechnung kostenneutral');

const ocrFirstProfile = L.newProfile('OCR zuerst', '#fff');
const ocrFirstSession = { id: 'ocr-first', startTs: t0, endTs: null, startMoney: 500, points: [] };
L.addOCRCheckpoint(ocrFirstProfile, ocrFirstSession, 500, 500, t0 + 1000, t0, 'Bucks');
eq(L.addOCRCheckpoint(ocrFirstProfile, ocrFirstSession, 450, 500, t0 + 2000, t0 + 1000, 'Bucks'), -50, 'OCR protokolliert eine zunächst unbekannte Abnahme');
eq(ocrFirstProfile.purchases.length, 1, 'OCR legt vor manueller Erfassung einen Kauf an');
L.addPurchase(ocrFirstProfile, 'box:b', 1, 50, t0 + 3000, 'Bucks');
eq(ocrFirstProfile.purchases.length, 1, 'Späterer manueller Kauf entfernt die passende OCR-Buchung');
eq(ocrFirstProfile.purchases[0].item, 'box:b', 'Manueller Kauf bleibt nach Abgleich erhalten');

const currencyProfile = L.newProfile('Getrennte Währungen', '#fff');
currencyProfile.manualMoney.push({ ts: t0, money: 1000, currency: 'Bucks' });
currencyProfile.manualMoney.push({ ts: t0 + 1000, money: 250, currency: 'Gingerbread' });
L.addPurchase(currencyProfile, 'other:Event-Kauf', 1, 50, t0 + 2000, 'Gingerbread');
eq(L.currentMoney(currencyProfile, 'Bucks'), 1000, 'Gingerbread-Käufe ändern den Bucks-Kontostand nicht');
eq(L.currentMoney(currencyProfile, 'Gingerbread'), 200, 'Event-Kauf wird nur aus der Event-Währung abgezogen');
const currencySession = { id: 'currency-ocr', startTs: t0, endTs: null, startMoney: 1000, points: [], currency: 'Bucks' };
currencyProfile.sessions.push(currencySession);
L.addOCRCheckpoint(currencyProfile, currencySession, 300, 250, t0 + 4000, t0 + 3000, 'Gingerbread');
eq(L.lastCurrencyDelta(currencyProfile, 'Gingerbread'), 50, 'Event-OCR-Delta wird als Minigame-Verdienst vorgeschlagen');
eq(L.lastCurrencyDelta(currencyProfile, 'Bucks'), 0, 'Event-OCR-Delta fließt nicht in Bucks-Statistiken');

const eventPreset = L.validateEvent({
  id: 'winter', name: 'Winter Event', currency: 'Gingerbread', ends: '2027-01-04', version: 1,
  pets: [{ id: 'mouse', name: 'Mouse', emoji: '🐭', price: 100, rarity: 'Rare', goal: 1 }],
  boxes: [], checklist: [{ id: 'door', label: 'Calendar reward' }],
});
const activeEvents = { events: [
  { id: 'archived', archived: true, ends: '2026-12-31' },
  Object.assign({}, eventPreset, { id: 'winter', archived: false }),
  { id: 'spring', archived: false, ends: '2027-03-01' },
] };
eq(L.activeEvent(activeEvents, 'winter').id, 'winter', 'Aktiv ausgewähltes Event wird verwendet');
eq(L.activeEvent(activeEvents, 'archived').id, 'winter', 'Archivierte Auswahl fällt auf ein aktives Event zurück');
eq(L.eventEndTs(activeEvents, 'winter'), L.eventEndTsFromDate('2027-01-04'), 'Event-Enddatum stammt vom aktiven Preset');
const eventPetState = L.migrate({
  eventModelVersion: 1,
  settings: { target: 21 },
  pets: [{ id: 'mouse', name: 'Mouse', source: 'shop', price: 100 }, { id: 'buck-pet', name: 'Buck Pet', source: 'shop', price: 50 }],
  events: [eventPreset],
  profiles: [L.newProfile('Overview', '#fff')],
});
const eventPetTotals = L.totals(eventPetState, eventPetState.profiles[0]);
eq(eventPetTotals.rows.length, 1, 'Event-Pets erscheinen nicht in den Standard-Bucks-Zielen');
eq(eventPetTotals.rows[0].pet.id, 'buck-pet', 'Normale Bucks-Ziele bleiben in den Übersichtssummen');
eq(eventPetTotals.needTotal, 21, 'Event-Pets verfälschen nicht das 21er-Standardziel');
const installedEvent = L.mergeEventPreset(null, eventPreset), eventProfile = L.newProfile('Event', '#fff');
L.eventProgress(eventProfile, installedEvent.id).goals.mouse = 3;
L.addPurchase(eventProfile, 'event:winter:mouse', 1, 100, t0, 'Gingerbread');
L.addMinigameRun(eventProfile, 'winter', 'Race', 120, 2, t0);
const updatedEvent = L.mergeEventPreset(installedEvent, Object.assign({}, eventPreset, {
  version: 2,
  pets: eventPreset.pets.concat([{ id: 'bear', name: 'Bear', emoji: '🐻', price: 200, rarity: 'Ultra-Rare', goal: 1 }]),
}));
eq(updatedEvent.pets.length, 2, 'Preset-Update ergänzt neue Pets');
eq(updatedEvent.version, 2, 'Preset-Update übernimmt die neue Version');
eq(L.eventRows(updatedEvent, eventProfile)[0].have, 1, 'Preset-Update erhält Käufe');
eq(L.eventRows(updatedEvent, eventProfile)[0].need, 3, 'Preset-Update erhält Profilziele');
eq(L.minigameStats(eventProfile, 'winter')[0].perMinute, 60, 'Minigame-Effizienz wird pro Minute berechnet');
eq(L.validateEvent(eventPreset).currency, 'Gingerbread', 'Strenge Event-Validierung akzeptiert gültige Presets');
const christmasPreset = L.validateEvent(require('../events/christmas-2026.json'));
const christmasProfile = L.newProfile('Christmas', '#fff');
const christmasPlan = L.eventPlan(christmasPreset, christmasProfile, t0, 4, { confidence: 0.9 });
eq(christmasPreset.version, 2, 'Christmas-Preset enthält die aktualisierte Version');
eq(christmasPreset.boxes[0].name, 'Snowy Box', 'Snowy Box wird aus dem Event-Preset geladen');
eq(christmasPlan.currency, 'Gingerbread', 'Event-Planer verwendet die Event-Währung');
eq(christmasPlan.groups[0].rows.length, 4, 'Event-Box enthält ihre vier Event-Pets');
eq(christmasPlan.groups[0].items.length, 4, 'Event-Box-Drops fließen in die Wahrscheinlichkeitsrechnung ein');
eq(christmasPlan.groups[0].items.reduce((sum, item) => sum + item.p, 0), 1, 'Event-Box-Drop-Chancen summieren sich auf 100 %');
eq(L.money(1000, 'Bucks'), '1.000 $', 'Bucks behalten im Währungs-Format das Dollarzeichen');
const apiPreset = L.validateEvent({
  id: 'api-event', name: 'API Event', currency: 'Gingerbread', ends: '', version: 1,
  pets: [{ id: 'shop-pet', name: 'Shop Pet', emoji: '🐾', price: 100, rarity: 'Common', goal: 1 }],
  boxes: null, checklist: null,
});
eq(apiPreset.boxes.length + apiPreset.checklist.length, 0, 'Backend-Presets ohne Boxen/Checkliste bleiben verwendbar');
let invalidEventRejected = false;
try { L.validateEvent(Object.assign({}, eventPreset, { currency: '<img src=x onerror=alert(1)>' })); } catch (_) { invalidEventRejected = true; }
eq(invalidEventRejected ? 1 : 0, 1, 'Event-Validierung weist ungültige Währung zurück');

console.log(fails ? fails + ' Test(s) fehlgeschlagen' : 'Alle Tests bestanden'); process.exit(fails ? 1 : 0);
