// Kawasan penghantaran GSB: Daerah Kuala Terengganu (+ ~1.5 km). Sama dengan KAWASAN dalam apps-script/Code.gs.
const GSB_KAWASAN = [[5.2274,102.9669],[5.2679,102.9683],[5.2758,102.9748],[5.2952,102.967],[5.3113,102.9719],[5.3207,102.9863],[5.3186,103.002],[5.3277,103.0142],[5.3363,103.0375],[5.3495,103.0515],[5.36,103.056],[5.3638,103.0641],[5.3632,103.0728],[5.3564,103.0808],[5.3522,103.0976],[5.3345,103.1191],[5.345,103.1243],[5.3554,103.141],[5.3545,103.155],[5.3427,103.1654],[5.3298,103.1667],[5.2687,103.2],[5.2611,103.1985],[5.2539,103.1901],[5.2421,103.1848],[5.2368,103.1649],[5.2288,103.1616],[5.2175,103.1624],[5.207,103.1565],[5.1963,103.1266],[5.1977,103.1148],[5.2039,103.1084],[5.2162,103.1079],[5.2361,103.116],[5.247,103.1035],[5.2443,103.097],[5.2454,103.0887],[5.2368,103.0878],[5.2224,103.0785],[5.2113,103.0609],[5.2019,103.0543],[5.1994,103.0441],[5.2052,103.0321],[5.2181,103.0255],[5.2218,103.0169],[5.2113,102.992],[5.2133,102.9809],[5.2274,102.9669]];
function gsbDalamKawasan(lat, lng){
  if(!(isFinite(lat) && isFinite(lng))) return false;
  let c = false;
  for(let i = 0, j = GSB_KAWASAN.length - 1; i < GSB_KAWASAN.length; j = i++){
    const [yi, xi] = GSB_KAWASAN[i], [yj, xj] = GSB_KAWASAN[j];
    if((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// Peta (Leaflet + OpenStreetMap)
function gsbPeta(el, lat, lng, zoom){
  const m = L.map(el, {zoomControl: true, attributionControl: true}).setView([lat || 5.3302, lng || 103.1408], zoom || 13);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 19, attribution: "© OpenStreetMap"}).addTo(m);
  return m;
}
function gsbPin(emoji, warna){
  return L.divIcon({className: "gsb-pin", html: `<div style="background:${warna || "#c62828"};width:38px;height:38px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.45)"><span style="transform:rotate(45deg);font-size:19px">${emoji}</span></div>`,
    iconSize: [38, 38], iconAnchor: [19, 38]});
}
