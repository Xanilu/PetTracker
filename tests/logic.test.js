// Einfache Tests für die Rechenlogik: node tests/logic.test.js
const L = require('../web/logic.js');
let fails = 0;
const eq = (a, b, m) => { const ok = Math.abs(a - b) < 1e-6; console.log((ok ? 'OK   ' : 'FAIL ') + m + (ok ? '' : ` (erwartet ${b}, bekommen ${a})`)); if (!ok) fails++; };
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
console.log(fails ? fails + ' Test(s) fehlgeschlagen' : 'Alle Tests bestanden'); process.exit(fails ? 1 : 0);
