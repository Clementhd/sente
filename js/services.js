// Services en ligne : itinéraires, altitudes, lieux, points utiles, météo.
// Pour utiliser ton propre serveur BRouter, change seulement l'adresse BROUTER.
const Svc = (() => {
  const BROUTER = 'https://brouter.de/brouter';
  const IGN = 'https://data.geopf.fr';
  const OVERPASS = 'https://overpass.private.coffee/api/interpreter';
  const METEO = 'https://api.open-meteo.com/v1/forecast';
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const TECH = { T2: [2, 1], T3: [3, 1], T5: [5, 3] };

  /* Itinéraires */
  // o : {mode, tech, short, flat, forest, alt}
  function routeUrl(points, o) {
    const p = new URLSearchParams({
      lonlats: points.map(q => q.x.toFixed(6) + ',' + q.y.toFixed(6)).join('|'),
      profile: o.short ? 'shortest' : 'hiking-mountain', alternativeidx: o.alt || 0, format: 'geojson',
    });
    if (!o.short) {
      const t = TECH[o.tech] || TECH.T3;
      const v = o.mode === 'road'
        ? { iswet: 1, SAC_scale_limit: 0, SAC_scale_preferred: 0, hiking_routes_preference: 0.1 }
        : { SAC_scale_limit: t[0], SAC_scale_preferred: t[1], hiking_routes_preference: 0.6 };
      if (o.flat) v.consider_elevation = 1;
      if (o.forest) v.consider_forest = 1;
      v.allow_ferries = 0;
      for (const k in v) p.set('profile:' + k, v[k]);
    }
    return BROUTER + '?' + p;
  }
  // Le serveur public coupe une demande quand il est chargé : ce n'est pas une absence de chemin, on réessaie après une pause.
  const busy = e => /watchdog|killed|too busy/i.test(e.message) || e.http === 429 || e.http >= 500;
  async function route(points, o, ms = 30000, alive = () => true) {
    for (let i = 0; ; i++) {
      try {
        const f = (await Net.json(routeUrl(points, o), ms)).features[0];
        return Core.tag(f.geometry.coordinates.map(q => [q[0], q[1], q[2] == null ? null : q[2]]), f.properties && f.properties.messages);
      } catch (e) {
        if (busy(e)) e.http = 503;
        if (i >= 4 || !alive() || e.http !== 503) throw e;
        await wait(1200 * (i + 1) + Math.random() * 600);
        if (!alive()) throw e;
      }
    }
  }
  // 'net' : pas de réseau, 'busy' : serveur saturé, 'none' : aucun chemin
  const reason = e => !e.http ? 'net' : e.http === 429 || e.http === 403 || e.http >= 500 ? 'busy' : 'none';

  /* Altitudes IGN d'une liste de points [x,y], ou null si une seule manque */
  async function alts(c) {
    const z = [];
    for (let i = 0; i < c.length; i += 120) {
      const k = c.slice(i, i + 120), l = n => k.map(q => q[n].toFixed(6)).join('%7C');
      try {
        const j = await Net.json(`${IGN}/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${l(0)}&lat=${l(1)}&resource=ign_rge_alti_wld&delimiter=%7C&zonly=true`, 15000);
        z.push(...j.elevations.map(q => typeof q === 'number' ? q : q.z));
      } catch { return { error: true }; }
      await wait(230); // au plus 5 demandes par seconde
    }
    return { z: z.length === c.length && z.every(q => q > -1000) ? z : null }; // -99999 : hors couverture
  }

  /* Lieux */
  const one = y => Array.isArray(y) ? y[0] : y;
  async function places(text) {
    const j = await Net.json(`${IGN}/geocodage/search?q=${encodeURIComponent(text)}&index=poi,address&limit=6`, 10000);
    return j.features.map(f => {
      const p = f.properties, [x, y] = f.geometry.coordinates;
      return { x, y, name: p.toponym || p.label || one(p.name) || 'Lieu', where: [one(p.city), one(p.postcode)].filter(Boolean).join(', ') };
    });
  }
  async function nameAt(x, y) {
    const j = await Net.json(`${IGN}/geocodage/reverse?index=address&lon=${x.toFixed(5)}&lat=${y.toFixed(5)}&limit=1`, 8000);
    const p = j.features[0] && j.features[0].properties;
    if (!p) return '';
    return (p.district || p.city || '').replace(' Arrondissement', '');
  }

  /* Points utiles d'OpenStreetMap le long d'une ligne [[lat,lng]…] */
  const KINDS = {
    water: { label: 'Eau', icon: 'droplets', sym: 'Drinking Water', q: ['node[amenity=drinking_water]'], name: 'Eau potable' },
    wc: { label: 'Toilettes', icon: 'toilet', sym: 'Restroom', q: ['nwr[amenity=toilets]'], name: 'Toilettes' },
    food: { label: 'À manger', icon: 'croissant', sym: 'Restaurant', q: ['node[shop~"^(bakery|convenience|supermarket)$"]', 'node[amenity=cafe]'], name: 'Commerce' },
    view: { label: 'Points de vue', icon: 'eye', sym: 'Scenic Area', q: ['node[tourism=viewpoint]', 'node[natural=peak]'], name: 'Point de vue' },
  };
  const kindOf = t => t.amenity === 'drinking_water' ? 'water' : t.amenity === 'toilets' ? 'wc' : t.shop || t.amenity === 'cafe' ? 'food' : 'view';
  async function pois(kinds, line, radius) {
    const around = `(around:${radius},${line.map(p => p.map(v => v.toFixed(4)).join(',')).join(',')})`;
    const query = `[out:json][timeout:25];(${kinds.flatMap(k => KINDS[k].q).map(s => s + around + ';').join('')});out center 400;`;
    for (let i = 0; ; i++) {
      try {
        const j = await Net.json(OVERPASS, 35000, query);
        if (j.remark && !j.elements.length) { const e = new Error(j.remark); e.http = 503; throw e; }
        return j.elements.map(e => {
          const t = e.tags || {}, c = e.center || e, kind = kindOf(t);
          return { x: c.lon, y: c.lat, kind, name: t.name || KINDS[kind].name };
        });
      } catch (e) { if (i || !e.http) throw e; await wait(10000); }
    }
  }

  /* Météo à l'heure du départ */
  const WMO = [[0, 'ciel dégagé'], [2, 'peu nuageux'], [3, 'couvert'], [48, 'brouillard'], [57, 'bruine'], [67, 'pluie'], [77, 'neige'], [82, 'averses'], [86, 'averses de neige'], [99, 'orage']];
  let meteo = null;
  async function weather(x, y, date) {
    const key = x.toFixed(2) + ',' + y.toFixed(2);
    if (!meteo || meteo.key !== key || Date.now() - meteo.at > 18e5) {
      const j = await Net.json(`${METEO}?latitude=${y.toFixed(2)}&longitude=${x.toFixed(2)}&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&timeformat=unixtime&timezone=auto&forecast_days=14`, 12000);
      meteo = { key, at: Date.now(), h: j.hourly };
    }
    const h = meteo.h, i = h.time.findIndex(t => Math.abs(t * 1000 - date) <= 18e5);
    if (i < 0 || h.temperature_2m[i] == null) return null;
    const code = h.weather_code[i];
    return { temp: h.temperature_2m[i], rain: h.precipitation_probability[i], wind: h.wind_speed_10m[i], text: (WMO.find(w => code <= w[0]) || ['', ''])[1] };
  }
  return { IGN, KINDS, wait, route, reason, alts, places, nameAt, pois, weather };
})();
