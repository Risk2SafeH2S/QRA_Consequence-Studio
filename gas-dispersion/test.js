// Hand-check tests for dispersion.js. Run: node gas-dispersion/test.js
'use strict';
const D = require('./dispersion.js');
let fails = 0;
function near(name, got, want, tol) {
  const ok = Math.abs(got - want) <= tol * Math.abs(want);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ': got ' + got.toPrecision(5) + ', expected ' + want.toPrecision(5));
  if (!ok) fails++;
}

// 1. Briggs rural D at 1000 m: sy = 0.08*1000/sqrt(1.1), sz = 0.06*1000/sqrt(2.5)
let s = D.sigmas('D', 1000, 'rural');
near('Briggs rural D sigma_y @1 km', s.sy, 80 / Math.sqrt(1.1), 1e-9);
near('Briggs rural D sigma_z @1 km', s.sz, 60 / Math.sqrt(2.5), 1e-9);
// Briggs rural F at 500 m: sz = 0.016*500/(1+0.15)
near('Briggs rural F sigma_z @500 m', D.sigmas('F', 500, 'rural').sz, 8 / 1.15, 1e-9);
// Briggs urban D at 1000 m: sz = 0.14*1000/sqrt(1.3)
near('Briggs urban D sigma_z @1 km', D.sigmas('D', 1000, 'urban').sz, 140 / Math.sqrt(1.3), 1e-9);

// 2. Ground-level release, ground-level centreline: C = Q/(pi u sy sz)
const src = { Q: 1, H: 0, u10: 5, stab: 'D', terrain: 'rural' };
s = D.sigmas('D', 1000, 'rural');
const u1 = 5;   // ground release uses the 10 m wind
near('Wind for ground release = 10 m wind', D.windAtHeight(5, 0, 'D', 'rural'), 5, 1e-12);
near('Ground-level plume C @1 km', D.concentration(src, 1000, 0, 0), 1 / (Math.PI * u1 * s.sy * s.sz), 1e-9);

// 3. Wind profile: D rural p=0.15, 50 m height
near('Wind at 50 m (D, rural)', D.windAtHeight(5, 50, 'D', 'rural'), 5 * Math.pow(5, 0.15), 1e-9);

// 4. ppm conversion round trip and absolute value: 1000 ppm methane at 298.15 K
const c = D.ppmToKgm3(1000, 16.04, 298.15);
near('1000 ppm CH4 -> kg/m3', c, 1000e-6 * 101325 * 0.01604 / (8.314 * 298.15), 1e-9);
near('round trip ppm', D.kgm3ToPpm(c, 16.04, 298.15), 1000, 1e-9);

// 5. Choked flow: Crowl & Louvar Example 4-6 style check, nitrogen
//    0.1 in hole (2.54 mm), 200 psig (1480 kPa abs), 298 K, Cd 1, gamma 1.4
const g = D.gasDischarge({ P0: 200 * 6894.76 + 101325, T0: 298, d: 0.00254, MW: 28, gamma: 1.4, Cd: 1 });
console.log('INFO choked N2 0.1 in / 200 psig: ' + g.m.toFixed(5) + ' kg/s, choked=' + g.choked);
near('Choked N2 flow (independent hand calc 0.01721 kg/s)', g.m, 0.01721, 0.01);

// 6. Contour far edge is consistent with the concentration function
const Ct = D.ppmToKgm3(5000, 16.04, 298.15);
const k = D.contour({ Q: 2, H: 0, u10: 3, stab: 'F', terrain: 'rural' }, Ct, 0);
near('Contour edge returns target C', D.concentration({ Q: 2, H: 0, u10: 3, stab: 'F', terrain: 'rural' }, k.xFar, 0, 0), Ct, 1e-6);

// 7. Validation catches bad input
const errs = D.validate({ Q: NaN, H: -1, u10: 0.5, MW: 16, T: 298, z: 0, stab: 'G' });
console.log((errs.length === 4 ? 'PASS ' : 'FAIL ') + 'validation messages: ' + errs.length);
if (errs.length !== 4) fails++;

// 8. Mixtures
let m = D.mixture([{ id: 'methane', frac: 1 }]);
near('Pure methane MW', m.mw, 16.043, 1e-9);
near('Pure methane LFL', m.lfl, 5.0, 1e-9);
near('Pure methane gamma (Cp 35.7)', m.gamma, 35.7 / (35.7 - 8.314), 1e-9);
// Le Chatelier 50/50 methane/propane: 1/(0.5/5 + 0.5/2.1) = 2.9577
m = D.mixture([{ id: 'methane', frac: 50 }, { id: 'propane', frac: 50 }]);
near('Le Chatelier CH4/C3H8 50/50', m.lfl, 1 / (0.5 / 5 + 0.5 / 2.1), 1e-9);
// Inert dilution: 50 % N2 + 50 % CH4 -> 5/0.5 = 10 vol %
m = D.mixture([{ id: 'methane', frac: 0.5 }, { id: 'nitrogen', frac: 0.5 }]);
near('CH4 diluted 50 % N2', m.lfl, 10, 1e-9);
// Toxic: 2 mol % H2S -> mixture endpoint 100/0.02 = 5000 ppm
m = D.mixture([{ id: 'methane', frac: 98 }, { id: 'h2s', frac: 2 }]);
near('Sour gas toxic endpoint', m.tox, 5000, 1e-9);
// Not flammable when heavily diluted
m = D.mixture([{ id: 'methane', frac: 0.04 }, { id: 'nitrogen', frac: 0.96 }]);
console.log((m.lfl === null ? 'PASS ' : 'FAIL ') + '4 % CH4 in N2 reported non-flammable'); if (m.lfl !== null) fails++;
console.log((D.mixture([]) === null ? 'PASS ' : 'FAIL ') + 'empty mixture returns null'); if (D.mixture([]) !== null) fails++;

console.log(fails ? '\n' + fails + ' test(s) FAILED' : '\nAll tests passed');
process.exit(fails ? 1 : 0);
