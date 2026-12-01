# Gas Dispersion Calculator

A single-page web app for screening calculations of **continuous, passive (neutrally buoyant) gas releases**. It uses the Gaussian plume model with Pasquill-Gifford stability classes and Briggs dispersion coefficients. It runs entirely in the browser: there is no server, no build step and no external libraries.

## Features
- **Materials:** presets for methane, natural gas, ethane, propane, hydrogen, H₂S, ammonia, CO, chlorine, plus a custom gas.
- **Source term:** enter a release rate (kg/s) directly, or calculate it from pressure and hole size (choked or subsonic orifice flow).
- **Weather:** wind speed, stability A–F, rural or urban terrain, ambient temperature.
- **Geometry:** release height and receptor height (for example 0 m for the ground centreline, or the height of an HVAC intake).
- **Endpoints:** LFL, 50 % LFL, 20 % LFL, a toxic endpoint (e.g. IDLH) and a custom ppm value.
- **Results:**
  - maximum distance, start distance and maximum width for each endpoint
  - a log-log plot of centreline concentration
  - a plan-view footprint
  - a sensitivity table across stability classes A–F
- **Export:** CSV download and print.
- **Input checking:** validates inputs, and warns about dense gases and about wind/stability combinations that are physically unlikely.

## Files
| File | Purpose |
|---|---|
| `index.html` | User interface |
| `dispersion.js` | Physics engine; runs in the browser and in Node |
| `test.js` | Hand-check tests (`node gas-dispersion/test.js`) |

## Deploy on GitHub Pages
1. Merge this folder into the branch you publish from (normally `main`).
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then **Save**.
4. After a minute or two the app is live at
   `https://<owner>.github.io/<repository>/gas-dispersion/`

To run it locally, open `index.html` in a browser.

## Method
- **Plume:** C(x,y,z) = Q / (2π u σy σz) · exp(−y²/2σy²) · [exp(−(z−H)²/2σz²) + exp(−(z+H)²/2σz²)] (Crowl & Louvar, Eq. 5-49).
- **Dispersion coefficients:** σy and σz from Briggs (1973), for rural and urban terrain.
- **Wind speed:** releases at or below 10 m use the 10 m wind. Releases above 10 m use a power-law wind profile (EPA ISC3 exponents).
- **Orifice flow:** ideal-gas flow for choked and subsonic conditions (Crowl & Louvar, Ch. 4).
- **Units:** ppm ↔ mg/m³ conversion at ambient temperature and 1 atm.

## Limitations
These are screening results only. The model does **not** cover:
- dense or cold gases (MW above air, flashing or refrigerated releases);
- jet momentum and plume rise;
- instantaneous (puff) releases;
- obstacles, buildings or complex terrain;
- near-calm wind (below 1 m/s);
- averaging times other than about 10 minutes.

The Briggs coefficients were derived for about 100 m to 10 km, so treat results outside that range with caution. Use a validated package such as DNV PHAST for design, QRA and safety-case work.
