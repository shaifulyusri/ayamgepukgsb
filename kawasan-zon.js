// Caj hantar ikut jarak lurus dari kedai GSB Hiliran. Sama dengan ZON / ZON_KHAS / NERUS dalam apps-script/Code.gs.
const GSB_KEDAI = [5.310564, 103.126162];
// Zon caj ikut jarak lurus dari kedai, sama untuk Kuala Terengganu & Kuala Nerus: [hingga km, caj RM]; 0 = caj hantar dalam Tetapan (RM5)
const GSB_ZON = [[3, 0], [5, 6], [6.5, 7], [8, 8], [11, 9]];
// Kawasan khas (Kuala Terengganu atau Kuala Nerus, dalam 11 km) dengan caj sendiri (owner tetapkan). Sama dengan ZON_KHAS dalam Code.gs.
const GSB_ZON_KHAS = [];   // {nama, caj, poly}: kosong, owner pilih semua ikut bulatan (22 Dis)
// Daerah Kuala Nerus (sempadan OpenStreetMap, dipotong 11.4 km dari kedai). Sama dengan NERUS dalam apps-script/Code.gs.
const GSB_NERUS = [[5.40881,103.09496],[5.4078,103.09629],[5.4047,103.09904],[5.40446,103.10169],[5.4034,103.10327],[5.40431,103.10165],[5.40452,103.09966],[5.40394,103.09969],[5.40353,103.10028],[5.40256,103.10048],[5.3994,103.10246],[5.39886,103.10414],[5.39801,103.10433],[5.39788,103.10539],[5.39976,103.10425],[5.40246,103.10381],[5.40046,103.10418],[5.3986,103.10507],[5.39764,103.10583],[5.39633,103.10782],[5.39573,103.1111],[5.39675,103.11529],[5.39589,103.11688],[5.39413,103.11732],[5.39003,103.11529],[5.38788,103.11498],[5.386,103.11517],[5.38052,103.11891],[5.37645,103.12123],[5.35195,103.1331],[5.35067,103.13403],[5.35017,103.13478],[5.34798,103.13624],[5.34755,103.13597],[5.34716,103.13626],[5.3468,103.137],[5.34653,103.13689],[5.34594,103.13784],[5.34573,103.13767],[5.34446,103.13935],[5.34393,103.1387],[5.34655,103.13492],[5.34651,103.13309],[5.34695,103.13213],[5.34499,103.12832],[5.3453,103.12809],[5.34488,103.12692],[5.34211,103.1241],[5.3385,103.11885],[5.33615,103.11678],[5.33268,103.11436],[5.33182,103.11337],[5.32765,103.11052],[5.32694,103.10965],[5.32641,103.10667],[5.32525,103.1045],[5.3247,103.10224],[5.32484,103.10098],[5.32544,103.09974],[5.3262,103.09913],[5.32786,103.09884],[5.32905,103.09913],[5.33074,103.10012],[5.33211,103.10159],[5.33361,103.10161],[5.33418,103.10108],[5.33629,103.09542],[5.33904,103.09262],[5.34029,103.09077],[5.34208,103.08675],[5.34268,103.08256],[5.3417,103.07615],[5.34221,103.07208],[5.34305,103.06996],[5.34418,103.0683],[5.3453,103.06794],[5.3462,103.0679],[5.34688,103.06813],[5.34756,103.06895],[5.34877,103.06908],[5.35014,103.068],[5.35012,103.06731],[5.34964,103.06638],[5.34769,103.06514],[5.34395,103.06519],[5.34285,103.06504],[5.34159,103.06429],[5.33485,103.05631],[5.33204,103.05198],[5.32776,103.04779],[5.32601,103.04665],[5.32453,103.04634],[5.32336,103.04554],[5.32256,103.04356],[5.32244,103.03818],[5.32214,103.0365],[5.32131,103.0345],[5.31975,103.03267],[5.31739,103.0276],[5.31523,103.02474],[5.31599,103.02346],[5.32444,103.02425],[5.33192,103.02554],[5.33928,103.02738],[5.34649,103.02976],[5.3535,103.03266],[5.36028,103.03606],[5.36784,103.04065],[5.374,103.04508],[5.38074,103.05081],[5.3861,103.05616],[5.39106,103.0619],[5.39629,103.06902],[5.40089,103.07657],[5.40482,103.08448],[5.40881,103.09496]];
function gsbJarakKm(lat, lng){
  const r = Math.PI / 180, dLa = (lat - GSB_KEDAI[0]) * r, dLo = (lng - GSB_KEDAI[1]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(lat * r) * Math.cos(GSB_KEDAI[0] * r) * Math.sin(dLo / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
// Zon penghantaran: {kt, km, caj} (Kuala Terengganu) | {km, caj} (Kuala Nerus) | null (luar kawasan); caj 0 = caj dalam Tetapan
function gsbDalam(poly, lat, lng){
  let c = false;
  for(let i = 0, j = poly.length - 1; i < poly.length; j = i++){
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function gsbZon(lat, lng){
  if(!(isFinite(lat) && isFinite(lng))) return null;
  if(gsbDalam(GSB_NERUS, lat, lng)){                // Kuala Nerus: caj ikut jarak, had 11 km
    const km = gsbJarakKm(lat, lng), z = GSB_ZON.find(x => km <= x[0]), k = GSB_ZON_KHAS.find(x => gsbDalam(x.poly, lat, lng));
    return z ? {km: Math.ceil(km * 10) / 10, caj: k ? k.caj : z[1]} : null;
  }
  if(!gsbDalamKawasan(lat, lng)) return null;
  const km = gsbJarakKm(lat, lng), z = GSB_ZON.find(x => km <= x[0]);   // Kuala Terengganu
  const k = GSB_ZON_KHAS.find(x => gsbDalam(x.poly, lat, lng));
  return z ? {kt: true, km: Math.ceil(km * 10) / 10, caj: k ? k.caj : z[1]} : null;
}
