// Beredskapslager. Punktene følger DSBs sjekkliste for egenberedskap og kortversjonen av rådene.
import { daysBetween } from './logic.js';

export const WATER = 20; // liter drikkevann per person for én uke
const N = (key, group, cat, title, hint = '') => ({ key, group, cat, title, hint });
export const NEEDS = [
  N('vann', 'mat', 'Mat og drikke', 'Rent drikkevann', 'På kanner eller flasker'),
  N('mat', 'mat', 'Mat og drikke', 'Mat som tåler romtemperatur', 'Helst mat som kan spises uten oppvarming'),
  N('spesialmat', 'mat', 'Mat og drikke', 'Spesialmat', 'Ved allergi eller andre behov'),
  N('barnemat', 'mat', 'Mat og drikke', 'Barnemat', 'Hvis dere har små barn'),
  N('dyremat', 'mat', 'Mat og drikke', 'Mat og vann til kjæledyr', 'Hvis dere har dyr'),
  N('koking', 'utstyr', 'Matlaging', 'Grill, kokeapparat eller stormkjøkken'),
  N('brennstoff', 'utstyr', 'Matlaging', 'Ekstra gassbeholder eller brennstoff'),
  N('klaer', 'utstyr', 'Varme og lys', 'Varme klær, pledd, dyner eller soveposer'),
  N('ved', 'utstyr', 'Varme og lys', 'Ved', 'Hvis dere har vedovn eller peis'),
  N('ovn', 'utstyr', 'Varme og lys', 'Gass- eller parafinovn', 'Må være beregnet for innendørs bruk'),
  N('lykt', 'utstyr', 'Varme og lys', 'Lommelykter eller hodelykter', 'Batteri, sveiv eller solceller'),
  N('lys', 'utstyr', 'Varme og lys', 'Stearinlys og fyrstikker eller lighter'),
  N('radio', 'utstyr', 'Informasjon', 'DAB-radio', 'Batteri, sveiv eller solceller'),
  N('batteri', 'utstyr', 'Informasjon', 'Batterier og ladet batteribank'),
  N('telefonliste', 'utstyr', 'Informasjon', 'Viktige telefonnumre på papir', 'Nødnumre, legevakt, veterinær, familie, venner og naboer'),
  N('medisin', 'utstyr', 'Legemidler og førstehjelp', 'Legemidler', 'Viktige medisiner for minst én uke'),
  N('forstehjelp', 'utstyr', 'Legemidler og førstehjelp', 'Førstehjelpsutstyr'),
  N('jod', 'utstyr', 'Legemidler og førstehjelp', 'Jodtabletter', 'Barn og voksne under 40 år, gravide og ammende'),
  N('rent', 'utstyr', 'Hygiene', 'Håndsprit og våtservietter'),
  N('papir', 'utstyr', 'Hygiene', 'Ekstra toalettpapir'),
  N('poser', 'utstyr', 'Hygiene', 'Poser'),
  N('bind', 'utstyr', 'Hygiene', 'Bind og tamponger'),
  N('bleier', 'utstyr', 'Hygiene', 'Bleier', 'Hvis dere har små barn'),
  N('kontanter', 'utstyr', 'Avtaler og betaling', 'Litt kontanter og flere betalingskort'),
  N('overnatting', 'utstyr', 'Avtaler og betaling', 'Avtale om overnatting'),
  N('venn', 'utstyr', 'Avtaler og betaling', 'Beredskapsvenn', 'Avtal med familie, venner eller naboer hvordan dere hjelper hverandre'),
];
export const needId = key => 'need-' + key;

/** Siste dag en dato gjelder: «2027-06» er ut juni, «2027» er ut året. */
export function lastDay(s) {
  if (!s) return '';
  const [y, m, d] = s.split('-');
  if (d) return s;
  return m ? `${y}-${m}-${new Date(Date.UTC(+y, +m, 0)).getUTCDate()}` : `${y}-12-31`;
}
export function expiry(exp, now) {
  if (!exp) return { level: 'none', days: Infinity };
  const days = daysBetween(now, lastDay(exp));
  return { days, level: days < 0 ? 'past' : days <= 31 ? 'soon' : 'ok' };
}
/** Samler sjekkliste og lager. state: poster av typen need, lots: partier med antall og dato. */
export function overview({ state, stock, lots, persons, now }) {
  const by = new Map(state.map(s => [s.id, s]));
  const items = stock.map(s => {
    const own = lots.filter(l => l.owner === s.id && l.qty > 0).map(l => ({ ...l, ...expiry(l.exp, now) })).sort((a, b) => a.days === b.days ? 0 : a.days - b.days);
    const good = own.filter(l => l.level !== 'past');
    return { ...s, lots: own, qty: own.reduce((n, l) => n + l.qty, 0), good: good.reduce((n, l) => n + l.qty, 0), first: own[0], level: own[0]?.level || 'empty' };
  }).sort((a, b) => { const x = a.first?.days ?? -Infinity, y = b.first?.days ?? -Infinity; return x === y ? a.name.localeCompare(b.name, 'nb') : x - y; });
  const custom = state.filter(s => s.title).map(s => ({ key: s.id, group: s.group, cat: 'Egne punkter', title: s.title, hint: '', custom: true }));
  const needs = [...NEEDS, ...custom].map(n => {
    const id = n.custom ? n.key : needId(n.key), st = by.get(id) || {}, from = items.filter(i => i.need === n.key && i.good > 0);
    const water = n.key === 'vann', have = water ? from.reduce((a, i) => a + i.good * (+i.liter || 0), 0) : 0, goal = water && persons ? WATER * persons : 0;
    const auto = water ? goal > 0 && have >= goal : from.length > 0;
    return { ...n, id, note: st.note || '', check: st.check || '', na: !!st.na, auto, from, have, goal, ok: auto || !!st.ok };
  });
  const live = needs.filter(n => !n.na);
  return { items, needs, total: live.length, ok: live.filter(n => n.ok).length };
}
