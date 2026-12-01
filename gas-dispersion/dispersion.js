/* Gas Dispersion Calculator: physics engine (no dependencies).
 *
 * Continuous passive (neutrally buoyant) release, Gaussian plume model with
 * ground reflection, Pasquill-Gifford stability classes and Briggs (1973)
 * dispersion coefficients, rural or urban.
 *
 * References:
 *   - Briggs, G.A. (1973), as tabulated in Crowl & Louvar, Chemical Process
 *     Safety, 3rd ed., Table 5-2; CCPS Guidelines for Consequence Analysis.
 *   - Gaussian plume with reflection: Crowl & Louvar Eq. 5-49.
 *   - Choked / subsonic gas discharge: Crowl & Louvar Eq. 4-49 to 4-51.
 *   - Wind profile power law exponents (releases above 10 m): EPA ISC3.
 *
 * Works in the browser (window.Dispersion) and in Node (module.exports).
 */
(function (root) {
  'use strict';

  const R = 8.314;          // J/mol/K
  const P_ATM = 101325;     // Pa
  const X_MIN = 1;          // m, smallest distance evaluated
  const X_MAX = 100000;     // m, largest distance evaluated

  const CLASSES = ['A', 'B', 'C', 'D', 'E', 'F'];

  // Power-law wind profile exponents (EPA ISC3)
  const WIND_EXP = {
    rural: { A: 0.07, B: 0.07, C: 0.10, D: 0.15, E: 0.35, F: 0.55 },
    urban: { A: 0.15, B: 0.15, C: 0.20, D: 0.25, E: 0.30, F: 0.30 }
  };

  // Briggs sigma_y, sigma_z (m) at downwind distance x (m)
  function sigmas(stab, x, terrain) {
    const s = String(stab).toUpperCase();
    if (CLASSES.indexOf(s) < 0) throw new Error('Unknown stability class: ' + stab);
    if (terrain === 'urban') {
      const sy = { A: 0.32, B: 0.32, C: 0.22, D: 0.16, E: 0.11, F: 0.11 }[s] * x / Math.sqrt(1 + 0.0004 * x);
      let sz;
      if (s === 'A' || s === 'B') sz = 0.24 * x * Math.sqrt(1 + 0.001 * x);
      else if (s === 'C') sz = 0.20 * x;
      else if (s === 'D') sz = 0.14 * x / Math.sqrt(1 + 0.0003 * x);
      else sz = 0.08 * x / Math.sqrt(1 + 0.0015 * x);
      return { sy, sz };
    }
    const sy = { A: 0.22, B: 0.16, C: 0.11, D: 0.08, E: 0.06, F: 0.04 }[s] * x / Math.sqrt(1 + 0.0001 * x);
    let sz;
    switch (s) {
      case 'A': sz = 0.20 * x; break;
      case 'B': sz = 0.12 * x; break;
      case 'C': sz = 0.08 * x / Math.sqrt(1 + 0.0002 * x); break;
      case 'D': sz = 0.06 * x / Math.sqrt(1 + 0.0015 * x); break;
      case 'E': sz = 0.03 * x / (1 + 0.0003 * x); break;
      default:  sz = 0.016 * x / (1 + 0.0003 * x); break;
    }
    return { sy, sz };
  }

  // Plume transport wind speed for release height h (m), from the 10 m wind u10.
  // The 10 m wind is used for releases at or below 10 m (standard screening
  // practice; reducing it toward the ground would push it below the model's
  // validity range). Above 10 m the power-law profile is applied.
  function windAtHeight(u10, h, stab, terrain) {
    const p = WIND_EXP[terrain === 'urban' ? 'urban' : 'rural'][String(stab).toUpperCase()];
    return u10 * Math.pow(Math.max(h, 10) / 10, p);
  }

  // Ideal-gas conversions
  function kgm3ToPpm(c, MW, T) { return c * 1e6 * (R * T) / (P_ATM * MW / 1000); }
  function ppmToKgm3(ppm, MW, T) { return ppm / 1e6 * (P_ATM * MW / 1000) / (R * T); }

  // Gas discharge through an orifice. P0 (Pa abs), T0 (K), d (m), MW (g/mol), gamma, Cd
  function gasDischarge(o) {
    const M = o.MW / 1000;
    const A = Math.PI * o.d * o.d / 4;
    const g = o.gamma;
    const Pchoke = P_ATM * Math.pow((g + 1) / 2, g / (g - 1));
    if (o.P0 <= P_ATM) return { m: 0, choked: false, Pchoke };
    if (o.P0 >= Pchoke) {
      const m = o.Cd * A * o.P0 * Math.sqrt(g * M / (R * o.T0) * Math.pow(2 / (g + 1), (g + 1) / (g - 1)));
      return { m, choked: true, Pchoke };
    }
    const r = P_ATM / o.P0;
    const m = o.Cd * A * o.P0 * Math.sqrt(2 * M / (R * o.T0) * g / (g - 1) * (Math.pow(r, 2 / g) - Math.pow(r, (g + 1) / g)));
    return { m, choked: false, Pchoke };
  }

  /* Concentration (kg/m3) at (x, y, z) for a continuous release.
   * s = { Q kg/s, H release height m, u10 m/s, stab, terrain } */
  function concentration(s, x, y, z) {
    if (x <= 0) return 0;
    const { sy, sz } = sigmas(s.stab, x, s.terrain);
    const u = windAtHeight(s.u10, s.H, s.stab, s.terrain);
    const vert = Math.exp(-Math.pow(z - s.H, 2) / (2 * sz * sz)) + Math.exp(-Math.pow(z + s.H, 2) / (2 * sz * sz));
    return s.Q / (2 * Math.PI * u * sy * sz) * Math.exp(-y * y / (2 * sy * sy)) * vert;
  }

  // Log-spaced distance grid
  function grid(n) {
    const out = [];
    const a = Math.log(X_MIN), b = Math.log(X_MAX);
    for (let i = 0; i < n; i++) out.push(Math.exp(a + (b - a) * i / (n - 1)));
    return out;
  }

  /* Contour for a threshold concentration Ct (kg/m3) at receptor height z.
   * Returns the furthest downwind distance, the nearest distance (an elevated
   * plume may only reach the receptor height some way downwind), maximum
   * half-width and the plan-view outline points. */
  function contour(s, Ct, z) {
    const xs = grid(600);
    let xFar = null, xNear = null, maxHalf = 0, xAtMax = null;
    const pts = [];
    for (const x of xs) {
      const c0 = concentration(s, x, 0, z);
      if (c0 >= Ct) {
        if (xNear === null) xNear = x;
        xFar = x;
        const { sy } = sigmas(s.stab, x, s.terrain);
        const half = sy * Math.sqrt(2 * Math.log(c0 / Ct));
        pts.push([x, half]);
        if (half > maxHalf) { maxHalf = half; xAtMax = x; }
      }
    }
    // refine far edge by bisection between grid points
    if (xFar !== null && xFar < X_MAX) {
      let lo = xFar, hi = xFar * Math.exp((Math.log(X_MAX) - Math.log(X_MIN)) / 599);
      for (let i = 0; i < 50; i++) {
        const mid = 0.5 * (lo + hi);
        if (concentration(s, mid, 0, z) >= Ct) lo = mid; else hi = mid;
      }
      xFar = lo;
      pts.push([xFar, 0]);
    }
    return {
      reached: xFar !== null,
      xNear, xFar, maxHalfWidth: maxHalf, xAtMaxWidth: xAtMax,
      atLimit: xFar !== null && xFar >= X_MAX * 0.999,
      points: pts
    };
  }

  // Centreline profile for plotting
  function centreline(s, z, n) {
    return grid(n || 200).map((x) => ({ x, c: concentration(s, x, 0, z) }));
  }

  // Input validation: returns a list of error messages (empty = OK)
  function validate(s) {
    const e = [];
    const pos = (v, name) => { if (!(Number.isFinite(v) && v > 0)) e.push(name + ' must be a positive number.'); };
    pos(s.Q, 'Release rate');
    pos(s.u10, 'Wind speed');
    pos(s.MW, 'Molecular weight');
    pos(s.T, 'Ambient temperature');
    if (!(Number.isFinite(s.H) && s.H >= 0)) e.push('Release height must be zero or positive.');
    if (!(Number.isFinite(s.z) && s.z >= 0)) e.push('Receptor height must be zero or positive.');
    if (CLASSES.indexOf(String(s.stab).toUpperCase()) < 0) e.push('Stability class must be A to F.');
    if (Number.isFinite(s.u10) && s.u10 > 0 && s.u10 < 1) e.push('Wind speed below 1 m/s: the Gaussian plume model is not valid in near-calm conditions.');
    return e;
  }

  // Applicability warnings (results still produced)
  function warnings(s) {
    const w = [];
    const stab = String(s.stab).toUpperCase();
    if ((stab === 'A' || stab === 'B') && s.u10 > 6) w.push('Stability ' + stab + ' with wind above 6 m/s is not a physically consistent combination (Pasquill table).');
    if ((stab === 'E' || stab === 'F') && s.u10 > 5) w.push('Stability ' + stab + ' with wind above 5 m/s is not a physically consistent combination (Pasquill table).');
    if (s.MW > 34) w.push('Gas is heavier than air (MW ' + s.MW + '). A passive Gaussian model can under-predict near-field hazard distances for dense clouds; use a dense-gas model (e.g. DNV PHAST) for design.');
    if (s.Tgas !== undefined && s.Tgas < s.T - 30) w.push('Released gas is much colder than ambient, so it may behave as a dense gas.');
    return w;
  }

  const api = {
    R, P_ATM, CLASSES, WIND_EXP, X_MIN, X_MAX,
    sigmas, windAtHeight, kgm3ToPpm, ppmToKgm3, gasDischarge,
    concentration, contour, centreline, validate, warnings
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Dispersion = api;
})(typeof window !== 'undefined' ? window : globalThis);
