(function(){
  // ?obs=1: modo OBS (solo la carta, fondo transparente) con la configuración que viene en el enlace
  const PARAMS = new URLSearchParams(location.search);
  const OBS = PARAMS.get('obs') === '1';
  // ---- Ajustes ----
  const SHOW_MS = 5000;   // tiempo que se muestra cada carta flotando
  const FLIP_MS = 1900;   // duración de la vuelta completa (lenta y suave)
  // con «reducir movimiento» en el sistema, la carta flota mucho menos (salvo en OBS, que es para el directo)
  const AMP_MAX = !OBS && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1;

  const thumbsEl = document.getElementById('thumbs');
  const emptyHint = document.getElementById('emptyHint');
  // reversos por defecto
  const BACK_NORMAL = 'assets/reversos/op-normal.webp';
  const BACK_LEADER = 'assets/reversos/op-lider.webp';
  const GAME_BACKS = {pkm: 'assets/reversos/pokemon.webp'};
  // ---- Top por expansión: se consulta en vivo al cargar la página (ver js/consulta.js) ----
  const GAME_NAMES = {op:'One Piece', pkm:'Pokémon'};
  let game = 'op';
  const SETS_BY_GAME = {};      // juego -> expansiones consultadas
  const gameSets = g => SETS_BY_GAME[g] || [];
  const setSelect = document.getElementById('setSelect');
  const setStatus = document.getElementById('setStatus');
  const setCache = new Map();   // juego/código -> cartas ya consultadas en esta visita
  let activeSet = '';           // expansión que se está viendo
  let setToken = 0;
  const fmtDate = d => d.toLocaleDateString('es-ES') + ' ' + d.toLocaleTimeString('es-ES', {hour:'2-digit', minute:'2-digit'});
  let queriedAt = null;         // hora de la última consulta de precios
  let priceDate = '';           // día en que la fuente tomó esos precios
  let cmDate = '';              // día de los precios de Cardmarket (guía diaria en One Piece, TCGdex en Pokémon)
  let EUR_RATE = 0.8775;        // 1 $ = x €; se sustituye por el cambio del día al cargar
  let rateDate = '';
  const rateReady = Consulta.tipoCambio().then(r=>{ EUR_RATE = r.rate; rateDate = r.date; }).catch(()=>{});
  const MAX_CARDS = 50;
  let currency = 'EUR';
  let limit = 10;
  const fmtPrice = v => {
    const eur = currency === 'EUR';
    const n = eur ? v * EUR_RATE : Number(v);
    const d = n < 100 ? 2 : 0;
    return eur ? n.toLocaleString('de-DE', {minimumFractionDigits:d, maximumFractionDigits:d}) + ' €'
               : '$' + n.toLocaleString('en-US', {minimumFractionDigits:d, maximumFractionDigits:d});
  };
  const stage = document.getElementById('stage');
  const card = document.getElementById('card');
  const holo = document.getElementById('holo');
  const placeholder = document.getElementById('placeholder');
  const placeholderText = document.getElementById('placeholderText');
  const frontImg = document.getElementById('frontImg');
  const backImg = document.getElementById('backImg');
  const backPattern = document.getElementById('backPattern');
  const playBtn = document.getElementById('playBtn');

  let cards = [];
  let current = 0;
  let playing = false;
  let uid = 0;
  let selectMode = false;
  const selected = new Set(); // guarda las cartas (objetos) seleccionadas

  // estado de animación
  let rafId = null;
  let t0 = 0;              // inicio del bucle
  let phaseStart = 0;      // inicio de la fase actual
  let phase = 'show';      // 'show' | 'flip'
  let amp = 0;             // intensidad del flotar (sube suave al arrancar)
  let swapped = false;
  let pendingIndex = 0;
  const ph = Array.from({length:6}, ()=>Math.random()*Math.PI*2); // fases aleatorias

  function readFile(file){
    return new Promise((res, rej)=>{
      const r = new FileReader();
      r.onload = ()=>res(r.result);
      r.onerror = ()=>rej(new Error('no se pudo leer'));
      r.readAsDataURL(file);
    });
  }

  // iconos Phosphor (bold, MIT), uno solo por familia
  const ICON = {
    x: '<svg class="ico" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z"/></svg>',
    back: '<svg class="ico" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M228,128a100,100,0,0,1-98.66,100H128a99.39,99.39,0,0,1-68.62-27.29,12,12,0,0,1,16.48-17.45,76,76,0,1,0-1.57-109c-.13.13-.25.25-.39.37L54.89,92H72a12,12,0,0,1,0,24H24a12,12,0,0,1-12-12V56a12,12,0,0,1,24,0V76.72L57.48,57.06A100,100,0,0,1,228,128Z"/></svg>',
    check: '<svg class="ico" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z"/></svg>'
  };
  // ---- Lo que tiene desplazamiento también se arrastra con el ratón (con el dedo ya se desplaza solo) ----
  const arrastre = {activo: false};   // mientras se arrastra, la miniatura activa no se recoloca sola
  function hacerArrastrable(el){
    // vale para listas verticales y para la tira horizontal del móvil
    let id = null, x0 = 0, y0 = 0, sx0 = 0, sy0 = 0, movido = false;
    el.addEventListener('pointerdown', e=>{
      if(e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('.mini-btn')) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; sx0 = el.scrollLeft; sy0 = el.scrollTop; movido = false;
    });
    el.addEventListener('pointermove', e=>{
      if(e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if(!movido){
        if(Math.hypot(dx, dy) < 6) return;   // un clic con algo de temblor sigue siendo un clic
        movido = true; arrastre.activo = true; el.setPointerCapture(id); el.classList.add('arrastrando');
      }
      el.scrollLeft = sx0 - dx; el.scrollTop = sy0 - dy;
    });
    const fin = e=>{
      if(e.pointerId !== id) return;
      id = null; el.classList.remove('arrastrando');
      if(!movido) return;
      // el clic que llega al soltar no elige carta
      const tragar = ev=>{ ev.stopPropagation(); ev.preventDefault(); };
      el.addEventListener('click', tragar, {capture: true, once: true});
      setTimeout(()=>{ el.removeEventListener('click', tragar, {capture: true}); arrastre.activo = false; }, 0);
    };
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
  }
  hacerArrastrable(thumbsEl);

  // ---- Miniaturas sin huecos: tantas columnas como hagan falta para que todas quepan a la vista, lo más grandes posible.
  // Si no caben ni pequeñas (Top 50), la cuadrícula normal con desplazamiento. En la tira horizontal del móvil no se toca.
  const GAP = 8, MIN_W = 60, MAX_W = 130;
  function ajustarColumnas(){
    thumbsEl.style.gridTemplateColumns = '';
    const n = thumbsEl.children.length;
    if(!n || getComputedStyle(thumbsEl).gridAutoFlow.includes('column')) return;
    const W = thumbsEl.clientWidth - 6, H = thumbsEl.clientHeight - 9;   // menos el relleno de la lista
    if(W <= 0 || H <= 0) return;
    for(let c = Math.max(1, Math.ceil((W + GAP) / (MAX_W + GAP))); c <= 10; c++){
      const w = (W - GAP * (c - 1)) / c;
      if(w < MIN_W) break;
      const filas = Math.ceil(n / c), alto = filas * w * 88 / 63 + GAP * (filas - 1);
      if(alto <= H){ thumbsEl.style.gridTemplateColumns = 'repeat(' + c + ', minmax(0,1fr))'; return; }
    }
  }
  new ResizeObserver(ajustarColumnas).observe(thumbsEl);

  // esqueleto de carga con la forma final de las miniaturas
  function showSkeleton(n){
    thumbsEl.innerHTML = '';
    thumbsEl.classList.remove('selecting');
    emptyHint.style.display = 'none';
    for(let k=0;k<Math.min(n,12);k++){ const d = document.createElement('div'); d.className = 'thumb skeleton'; d.setAttribute('aria-hidden','true'); thumbsEl.appendChild(d); }
    thumbsEl.setAttribute('aria-busy','true');
    ajustarColumnas();
  }
  // al pasar de carta solo cambia la miniatura marcada (rehacerlas todas cada vez hacía parpadear las imágenes y
  // perder el foco del teclado), y la nueva se desplaza a la vista dentro de su lista, sin mover la página
  function marcarActiva(){
    let activa = null;
    thumbsEl.querySelectorAll('.thumb').forEach((t, i)=>{ t.classList.toggle('active', i === current); if(i === current) activa = t; });
    if(!activa || arrastre.activo) return;
    // posición de la miniatura dentro de la lista (vertical en escritorio, horizontal en el móvil)
    const a = activa.getBoundingClientRect(), l = thumbsEl.getBoundingClientRect();
    const dy = a.top < l.top ? a.top - l.top - 4 : a.bottom > l.bottom ? a.bottom - l.bottom + 6 : 0;
    const dx = a.left < l.left ? a.left - l.left - 4 : a.right > l.right ? a.right - l.right + 6 : 0;
    if(dx || dy) thumbsEl.scrollBy({left: dx, top: dy, behavior: 'smooth'});
  }
  function elegirCarta(i){
    if(phase==='flip') return;
    current = i; setFaces(i, i); marcarActiva();
    phaseStart = performance.now();
  }
  function renderThumbs(){
    thumbsEl.removeAttribute('aria-busy');
    thumbsEl.innerHTML = '';
    thumbsEl.classList.toggle('selecting', selectMode);
    emptyHint.style.display = cards.length || !activeSet ? 'none' : 'block';   // (sin expansión cargada aún, no es que no tenga cartas)
    renderSelBar();
    const cuenta = cards.length ? '('+cards.length+')' : '';
    document.getElementById('deckCount').textContent = cuenta;
    document.getElementById('tabCount').textContent = cuenta;
    cards.forEach((c, i)=>{
      const inputId = 'backInput_' + (uid++);
      const t = document.createElement('div');
      t.className = 'thumb' + (i===current?' active':'') + (c.back?' has-back':'') + (selected.has(c)?' selected':'') + (c.price!=null?' has-price':'');
      // se puede usar con el teclado: Tab hasta la miniatura e Intro o espacio
      t.tabIndex = 0; t.setAttribute('role', 'button');
      t.setAttribute('aria-label', (c.name || 'Carta ' + (i+1)) + (c.price!=null ? ', ' + fmtPrice(c.price) : ''));
      t.addEventListener('keydown', e=>{ if((e.key === 'Enter' || e.key === ' ') && e.target === t){ e.preventDefault(); t.click(); } });
      if(c.name) t.title = c.name + (c.id ? ' (' + c.id + ')' : '') + (c.price!=null ? ' · ' + fmtPrice(c.price) : '') + (c.precios ? '\n' + sourcesText(c) : '');
      // miniatura pequeña; la imagen grande solo se carga para la carta que se ve (y la siguiente)
      t.innerHTML =
        '<img src="'+(c.thumb || c.front)+'" alt="" loading="lazy" draggable="false">' +
        '<label class="mini-btn back-set" for="'+inputId+'" title="Añadir reverso" aria-label="Añadir reverso">' + ICON.back + '</label>' +
        '<button class="mini-btn remove" title="Quitar" aria-label="Quitar">' + ICON.x + '</button>' +
        '<input type="file" id="'+inputId+'" class="back-input" accept="image/*" style="display:none">' +
        '<span class="check">' + ICON.check + '</span>' +
        (c.price!=null ? '<span class="price">' + fmtPrice(c.price) + '</span>' : '');
      t.addEventListener('click', (e)=>{
        if(e.target.closest('.back-set') || e.target.closest('.remove') || e.target.closest('.back-input')) return;
        if(selectMode){
          if(selected.has(c)) selected.delete(c); else selected.add(c);
          renderThumbs();
          return;
        }
        elegirCarta(i);
      });
      t.querySelector('.remove').addEventListener('click', (e)=>{
        e.stopPropagation();
        selected.delete(c);
        // la carta que se ve sigue siendo la misma si se quita otra (antes, quitar una anterior la cambiaba)
        const vista = cards[current];
        cards.splice(i,1);
        current = vista === c ? Math.min(i, cards.length-1) : cards.indexOf(vista);
        current = Math.max(0, current);
        // si se quita a media vuelta, la vuelta se corta: la carta que iba a venir puede ya no estar
        phase = 'show'; phaseStart = performance.now();
        setFaces(current, current);
        renderThumbs(); updateButtons();
        if(!cards.length) stopPlaying();
      });
      t.querySelector('.back-input').addEventListener('change', async (e)=>{
        const f = e.target.files[0];
        if(!f) return;
        try{
          cards[i].back = await readFile(f);
          if(i===current && phase==='show') setFaces(current, current);
          renderThumbs();
        }catch(err){}
      });
      thumbsEl.appendChild(t);
    });
    ajustarColumnas();
  }

  const selBar = document.getElementById('selBar');
  const bulkBackInput = document.getElementById('bulkBackInput');

  function renderSelBar(){
    selBar.innerHTML = '';
    if(!cards.length){ selectMode = false; selected.clear(); return; }
    if(!selectMode){
      const b = document.createElement('button');
      b.textContent = 'Seleccionar varias';
      b.onclick = ()=>{ selectMode = true; renderThumbs(); };
      selBar.appendChild(b);
      return;
    }
    const all = document.createElement('button');
    const allSel = selected.size === cards.length;
    all.textContent = allSel ? 'Ninguna' : 'Todas';
    all.onclick = ()=>{ if(allSel) selected.clear(); else cards.forEach(c=>selected.add(c)); renderThumbs(); };

    const apply = document.createElement('label');
    apply.className = 'btn primary' + (selected.size ? '' : ' disabled');
    apply.htmlFor = 'bulkBackInput';
    apply.textContent = selected.size ? 'Poner reverso a ' + selected.size + (selected.size===1?' carta':' cartas') : 'Elige cartas';

    const cancel = document.createElement('button');
    cancel.textContent = 'Cancelar';
    cancel.onclick = ()=>{ selectMode = false; selected.clear(); renderThumbs(); };

    selBar.append(all, apply, cancel);
  }

  bulkBackInput.addEventListener('change', async ()=>{
    const f = bulkBackInput.files && bulkBackInput.files[0];
    bulkBackInput.value = '';
    if(!f || !selected.size) return;
    try{
      const url = await readFile(f);
      selected.forEach(c=>{ c.back = url; });
      if(phase==='show' && cards[current]) setBack(current);
      selected.clear();
      selectMode = false;
      renderThumbs();
    }catch(err){}
  });

  const priceTag = document.getElementById('priceTag');
  const priceVal = document.getElementById('priceVal');
  const priceLabel = priceTag.querySelector('.pt-label');
  function setPriceTag(i){
    const c = cards[i];
    if(c && c.price!=null){
      priceLabel.textContent = c.precios && c.precios.cardmarket ? 'Precio medio' : 'Precio de mercado';
      ponerPrecio(fmtPrice(c.price)); priceTag.hidden = false;
    }
    else priceTag.hidden = true;
  }
  // precio con los dígitos rodando (cuentakilómetros): cada cifra es una columna 0-9 que se desplaza hasta la nueva.
  // Si el precio tiene la misma forma que el anterior, cada cifra rueda desde la suya; si no, todas desde 0.
  let precioAnterior = '';
  function ponerPrecio(texto){
    if(texto === precioAnterior) return;
    const forma = t => t.replace(/\d/g, '0');
    const desde = forma(texto) === forma(precioAnterior) ? precioAnterior : texto.replace(/\d/g, '0');
    precioAnterior = texto;
    priceVal.setAttribute('aria-label', texto);
    priceVal.innerHTML = '';
    const columnas = [];
    [...texto].forEach((ch, k)=>{
      if(!/\d/.test(ch)){ const s = document.createElement('span'); s.textContent = ch; s.setAttribute('aria-hidden', 'true'); priceVal.appendChild(s); return; }
      const d = document.createElement('span'); d.className = 'od-d'; d.setAttribute('aria-hidden', 'true');
      const col = document.createElement('span'); col.className = 'od-col'; col.innerHTML = '<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span>';
      col.style.transform = 'translateY(' + (-Number(desde[k])) + 'em)';
      d.appendChild(col); priceVal.appendChild(d);
      columnas.push([col, Number(ch)]);
    });
    // al fotograma siguiente, cada columna rueda hasta su cifra (las de la derecha un poco después)
    void priceVal.offsetWidth;
    columnas.forEach(([col, n], j)=>{ col.style.transitionDelay = (j * 0.05) + 's'; col.style.transform = 'translateY(' + (-n) + 'em)'; });
  }
  // pokemontcg.io, si aún no tiene la imagen de una carta, contesta 404 pero con una imagen de relleno (un reverso de
  // 640 × 892) que el navegador pinta sin avisar del error; las suyas de verdad miden 733 × 1024
  const esRelleno = img => img.src.startsWith('https://images.pokemontcg.io/') && img.naturalWidth === 640 && img.naturalHeight === 892;
  function setFront(i){
    setPriceTag(i);
    const c = cards[i];
    if(!c){ placeholderText.textContent = activeSet ? 'Sin cartas' : 'Cargando cartas…'; placeholder.style.display='flex'; frontImg.style.display='none'; return; }
    placeholder.style.display='none';
    // si la imagen grande no existe, se pasa a la de respaldo (y se queda para siempre)
    frontImg.onerror = ()=>{
      if(c.alt && c.front !== c.alt){ c.front = c.alt; if(cards[current] === c || cards[pendingIndex] === c) setFront(cards.indexOf(c)); }
      // sin otra imagen: el aviso con el nombre, en vez del icono de imagen rota
      else if(frontImg.src === c.front){ frontImg.style.display = 'none'; placeholderText.textContent = 'Sin imagen: ' + (c.name || 'carta'); placeholder.style.display = 'flex'; }
    };
    frontImg.onload = ()=>{ if(esRelleno(frontImg)) frontImg.onerror(); };
    frontImg.src = c.front; frontImg.style.display='block';
    // las capas del relieve usan la misma imagen (ya descargada)
    reliefShade.src = reliefShine.src = foilMask.src = foilMaskInv.src = c.front;
    // se adelanta la descarga de la siguiente para que la vuelta no se quede en blanco
    const next = cards[(i+1) % cards.length];
    if(next && next !== c){
      const pre = new Image();
      pre.onerror = ()=>{ if(next.alt && next.front !== next.alt) next.front = next.alt; };
      pre.onload = ()=>{ if(esRelleno(pre)) pre.onerror(); };
      pre.src = next.front;
    }
  }
  function setBack(i){
    const c = cards[i];
    if(c && c.back){ backImg.src = c.back; backImg.style.display='block'; backPattern.style.display='none'; }
    else { backImg.style.display='none'; backPattern.style.display='flex'; }
  }
  function setFaces(fi, bi){ setFront(fi); setBack(bi); }

  // mueve el brillo y el reflejo según la inclinación
  function setLight(rx, ry){
    const hx = 50 + ry/18*45, hy = 50 - rx/8*40;
    const gx = 50 + ry/18*55, gy = 35 - rx/8*35;
    const hi = Math.min(1, (Math.abs(ry)/16 + Math.abs(rx)/8)/1.3);
    card.style.setProperty('--hx', hx.toFixed(1)+'%');
    card.style.setProperty('--hy', hy.toFixed(1)+'%');
    card.style.setProperty('--gx', gx.toFixed(1)+'%');
    card.style.setProperty('--gy', gy.toFixed(1)+'%');
    card.style.setProperty('--hi', hi.toFixed(2));
    card.style.setProperty('--hr', (ry*6).toFixed(1));
    setReliefLight(gx, gy);
  }

  // ---- Relieve ----
  // una sola luz para todo: llega desde donde está el reflejo del brillo (--gx, --gy). Cuanto más lejos del centro
  // está el reflejo, más rasante es la luz y más se marcan los relieves; con el reflejo en el centro, cae casi de frente.
  const RELIEF_MAX = 8;   // altura de los relieves con el deslizador al 100 %
  const reliefShade = document.getElementById('reliefShade');
  const reliefShine = document.getElementById('reliefShine');
  const foilMask = document.getElementById('foilMask');
  const foilMaskInv = document.getElementById('foilMaskInv');
  const reliefLights = document.querySelectorAll('.relief-light');
  const reliefDiffuse = document.querySelector('#fRelieveSombra feDiffuseLighting');
  let reliefOn = false, lastAz = null, lastEl = null;
  function setReliefLight(gx, gy){
    if(!reliefOn) return;
    const dx = gx - 50, dy = gy - 50;   // en % de la carta; y hacia abajo, igual que el azimut de SVG
    const az = Math.atan2(dy, dx) * 180 / Math.PI;
    const el = Math.max(25, Math.min(70, 70 - Math.hypot(dx, dy) * 1.1));
    // los filtros de luz son caros: solo se recalculan si la luz cambia de verdad
    if(lastAz !== null && Math.abs(az - lastAz) < 0.4 && Math.abs(el - lastEl) < 0.4) return;
    lastAz = az; lastEl = el;
    reliefLights.forEach(l=>{ l.setAttribute('azimuth', az.toFixed(1)); l.setAttribute('elevation', el.toFixed(1)); });
    // lo plano recibe sin(elevación) de luz: así queda siempre en gris medio (neutro en overlay) y solo cambian los relieves
    reliefDiffuse.setAttribute('diffuseConstant', (0.5 / Math.sin(el * Math.PI / 180)).toFixed(3));
  }
  // intensidad del relieve de 0 (sin relieve) a 100: altura de los relieves, fuerza de la sombra y del color en las aristas
  const relRange = document.getElementById('relRange');
  const relVal = document.getElementById('relVal');
  function setRelief(v){
    v = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
    relRange.value = v;
    relVal.textContent = v ? v + ' %' : 'No';
    card.dataset.relieve = v ? 'si' : 'no';
    card.style.setProperty('--rel', (v/100).toFixed(2));
    reliefOn = v > 0;
    document.querySelectorAll('#fRelieveSombra feDiffuseLighting, #fRelieveBrillo feSpecularLighting')
      .forEach(f=>f.setAttribute('surfaceScale', (v/100*RELIEF_MAX).toFixed(2)));
    lastAz = null;
  }
  relRange.addEventListener('input', ()=>setRelief(relRange.value));
  // enlaces de OBS antiguos: relieve=no / suave / marcado
  const RELIEF_NAMES = {no: 0, suave: 35, marcado: 75};

  document.getElementById('holoPicker').addEventListener('click', e=>{
    const b = e.target.closest('button'); if(!b) return;
    setHolo(b.dataset.holo);
  });
  function setHolo(name){
    card.dataset.holo = name;
    document.querySelectorAll('#holoPicker button').forEach(x=>x.setAttribute('aria-pressed', x.dataset.holo===name?'true':'false'));
    // sin brillo no hay intensidad que tocar
    intRange.disabled = name === 'ninguno';
  }

  const intRange = document.getElementById('intRange');
  const intVal = document.getElementById('intVal');
  intRange.addEventListener('input', ()=>setIntensity(intRange.value));
  function setIntensity(v){
    intRange.value = v;
    card.style.setProperty('--int', (v/100).toFixed(2));
    intVal.textContent = v + ' %';
  }

  // dónde brilla: «propio» = solo donde la carta deja ver la lámina (máscara sacada de su imagen); «toda» = toda la carta
  const foilSeg = document.getElementById('foilSeg');
  foilSeg.addEventListener('click', e=>{ const b = e.target.closest('button'); if(b) setFoil(b.dataset.foil); });
  function setFoil(f){
    card.dataset.foil = f;
    foilSeg.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed', x.dataset.foil===f ? 'true' : 'false'));
  }

  // valores de inicio del efecto foil
  const FX_DEFAULT = {holo: 'arcoiris', int: 35, rel: 0, foil: 'propio'};
  document.getElementById('fxReset').addEventListener('click', ()=>{
    setHolo(FX_DEFAULT.holo); setIntensity(FX_DEFAULT.int); setRelief(FX_DEFAULT.rel); setFoil(FX_DEFAULT.foil);
  });

  function updateButtons(){ const none = cards.length === 0; playBtn.disabled = none; document.getElementById('obsBtn').disabled = none; }

  const smooth = x => x*x*(3-2*x);          // suavizado sin tirones
  const smoother = x => x*x*x*(x*(x*6-15)+10);

  // pose de flotar: suma de ondas con fases aleatorias -> movimiento orgánico, nunca repetido igual
  function floatPose(t){
    const ry = 13*Math.sin(t*0.85+ph[0]) + 4*Math.sin(t*1.63+ph[1]);
    // rotateX positivo = la parte de abajo se acerca; va alternando arriba/abajo con sesgo hacia abajo
    const rx = 2 + 4.5*Math.sin(t*0.61+ph[2]) + 1.8*Math.sin(t*1.37+ph[3]);
    const rz = ry*0.12 + 0.8*Math.sin(t*0.47+ph[4]);
    const ty = -4 - 3.5*Math.sin(t*0.73+ph[5]);
    return {rx, ry, rz, ty};
  }

  function frame(now){
    const t = (now - t0)/1000;
    amp = Math.min(AMP_MAX, amp + 0.02); // arranca desde reposo de forma suave

    let flipAngle = 0;
    let damp = 1;

    if(phase==='show'){
      if(cards.length>1 && now - phaseStart >= SHOW_MS){
        phase = 'flip'; phaseStart = now; swapped = false;
        pendingIndex = (current+1)%cards.length;
      } else if(cards.length===1 && now - phaseStart >= SHOW_MS){
        phase = 'flip'; phaseStart = now; swapped = false;
        pendingIndex = current;
      }
      // el dorso que se ve al girar es el de la carta que llega (un líder llega con su dorso rojo)
      if(phase==='flip') setBack(pendingIndex);
    }
    if(phase==='flip'){
      const p = Math.min(1, (now - phaseStart)/FLIP_MS);
      flipAngle = 360*smoother(p);
      damp = 1 - 0.55*Math.sin(Math.PI*p); // el flotar se calma un poco durante la vuelta, sin cortarse
      if(!swapped && flipAngle >= 180){
        setFront(pendingIndex); // la cara delantera está oculta ahora mismo
        swapped = true;
      }
      if(p>=1){
        current = pendingIndex;
        setBack(current);
        marcarActiva();
        phase = 'show'; phaseStart = now;
        flipAngle = 0;
      }
    }

    // el precio se desvanece mientras la carta enseña el reverso y cambia a mitad de vuelta
    // zoom: el precio se encoge al empezar la vuelta y crece (con un pequeño rebote) con la carta nueva
    let ps = 1;
    if(phase==='flip'){
      const f = flipAngle/360;
      const pt = Math.min(1, (now - phaseStart)/FLIP_MS);   // tiempo real de la vuelta
      if(f < 0.5){
        // salida tipo cartoon: se infla de golpe y luego sale disparado hacia dentro
        const POP = 0.07, OUT = 0.34, BIG = 1.32;
        if(pt < POP){ const t = pt/POP; ps = 1 + (BIG-1)*(1-(1-t)*(1-t)); }
        else if(pt < OUT){ const t = (pt-POP)/(OUT-POP); ps = BIG*(1 - t*t*t); }
        else ps = 0;
      }
      else { const t = (f-0.5)*2, c1 = 1.70158, c3 = c1 + 1; ps = 1 + c3*Math.pow(t-1,3) + c1*Math.pow(t-1,2); }
    }
    priceTag.style.transform = 'scale(' + Math.max(0, ps).toFixed(3) + ')';
    const k = amp*damp;
    const pose = floatPose(t);
    card.style.transform =
      'translateY('+(pose.ty*k).toFixed(2)+'px) rotateX('+(pose.rx*k).toFixed(2)+'deg) rotateY('+(pose.ry*k + flipAngle).toFixed(2)+'deg) rotateZ('+(pose.rz*k).toFixed(2)+'deg)';
    // qué cara mira al frente: la otra se oculta a mano. backface-visibility sola no basta en algunas gráficas
    // (Chrome pinta la imagen del anverso en su propia capa y se veía por encima del dorso)
    card.dataset.cara = Math.cos((pose.ry*k + flipAngle) * Math.PI/180) * Math.cos(pose.rx*k * Math.PI/180) < 0 ? 'dorso' : 'anverso';

    setLight(pose.rx*k, pose.ry*k);

    rafId = requestAnimationFrame(frame);
  }

  function startPlaying(){
    if(!cards.length || playing) return;
    playing = true;
    stage.classList.add('autoplay');
    playBtn.textContent = 'Pausar';
    card.style.transition = 'none';
    amp = 0;
    t0 = performance.now();
    phase = 'show'; phaseStart = t0;
    setFaces(current, current);
    rafId = requestAnimationFrame(frame);
  }
  function stopPlaying(){
    playing = false;
    stage.classList.remove('autoplay');
    playBtn.textContent = 'Reproducir';
    if(rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if(phase==='flip'){ current = pendingIndex; phase='show'; }
    setFaces(current, current);
    marcarActiva();
    card.style.transition = 'transform .6s ease';
    card.style.transform = 'translateY(0) rotateX(0deg) rotateY(0deg) rotateZ(0deg)';
    // vuelve de frente con una transición: mientras tanto decide backface-visibility
    delete card.dataset.cara;
    setLight(0,0);
  }

  playBtn.addEventListener('click', ()=> playing ? stopPlaying() : startPlaying());

  // ---- Enlace para OBS: esta misma página con la configuración actual; OBS consulta los datos al cargarla ----
  const obsBtn = document.getElementById('obsBtn');
  const obsNote = document.getElementById('obsNote');
  const obsLink = document.getElementById('obsLink');
  const isDefaultBack = b => !b || b === BACK_NORMAL || b === BACK_LEADER || Object.values(GAME_BACKS).includes(b);
  function obsUrl(){
    const p = new URLSearchParams({obs: '1', juego: game, exp: activeSet, n: String(limit), brillo: card.dataset.holo, foil: card.dataset.foil, relieve: relRange.value, int: intRange.value, moneda: currency});
    return location.origin + location.pathname + '?' + p;
  }
  obsBtn.addEventListener('click', async ()=>{
    if(!activeSet) return;
    const url = obsUrl();
    obsLink.value = url;
    obsLink.focus(); obsLink.select();
    // corto: cabe en las dos líneas que la nota tiene reservadas
    const note = copied => obsNote.textContent = (copied ? 'Enlace copiado' : 'Copia el enlace') +
      (cards.some(c=>!isDefaultBack(c.back)) ? ' (sin tus reversos propios)' : '') +
      '. En OBS: Fuente → Navegador → pégalo en «URL», por ejemplo a 1080 × 1080.';
    note(false);
    // el portapapeles puede no contestar nunca (permisos): no se le espera para dar las instrucciones
    try{ await Promise.race([navigator.clipboard.writeText(url), new Promise((_, no)=>setTimeout(no, 2000))]); note(true); }catch(err){}
  });

  // ---- Selector de expansión ----
  function showDeck(list, code){
    if(playing) stopPlaying();
    selected.clear(); selectMode = false;
    cards = list; activeSet = code; current = 0; phase = 'show';
    setSelect.value = code;
    setFaces(0, 0); updateButtons(); renderThumbs();
    if(cards.length) startPlaying();
  }
  // cada expansión se consulta una vez por visita; al refrescar la página se vuelve a consultar
  async function fetchSet(code){
    const key = game + '/' + code;
    let pr = setCache.get(key);
    if(!pr){
      pr = Consulta.cartas(game, code).then(r=>Object.assign(r, {at: new Date()}));
      setCache.set(key, pr);
      pr.catch(()=>setCache.delete(key));
    }
    return pr;
  }
  const fmtDay = iso => iso.split('-').reverse().join('/');
  // precio medio en $ entre las fuentes que tengan la carta (Cardmarket va en € y se pasa a $)
  function avgPrice(p){
    const v = [p.tcgplayer];
    if(p.cardmarket) v.push(p.cardmarket / EUR_RATE);
    return v.reduce((a, b)=>a + b, 0) / v.length;
  }
  const fmtEur = v => v.toLocaleString('de-DE', {minimumFractionDigits:2, maximumFractionDigits:2}) + ' €';
  function sourcesText(c){
    if(!c.precios) return '';
    let t = 'TCGplayer ' + '$' + c.precios.tcgplayer.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
    if(c.precios.cardmarket) t += ' · Cardmarket ' + fmtEur(c.precios.cardmarket);
    return t;
  }
  function statusText(n){
    const withCm = cards.filter(c=>c.precios && c.precios.cardmarket).length;
    let t = 'Top ' + n + ' de ' + GAME_NAMES[game] + ' en inglés. ';
    if(withCm) t += 'Precio medio entre TCGplayer' + (priceDate ? ' (' + fmtDay(priceDate) + ')' : '') + ' y la tendencia de Cardmarket (' + (cmDate ? fmtDay(cmDate) : 'hoy') + (withCm < n ? ', ' + withCm + ' de ' + n + ' cartas; el resto solo TCGplayer' : '') + ')';
    else t += 'Precio de mercado en TCGplayer' + (priceDate ? ' del ' + fmtDay(priceDate) : '');
    t += ', consultado el ' + (queriedAt ? fmtDate(queriedAt) : '…');
    if(currency === 'EUR') t += ', pasado a euros (1 $ = ' + EUR_RATE.toLocaleString('de-DE',{maximumFractionDigits:4}) + ' €' + (rateDate ? ', cambio del ' + fmtDay(rateDate) : '') + ')';
    return t + '.';
  }
  // resumen corto que cabe en las dos líneas del estado; el texto completo va en el title (al pasar el ratón)
  function statusCorto(n){
    const withCm = cards.filter(c=>c.precios && c.precios.cardmarket).length;
    let t = 'Top ' + n + ' · ';
    if(withCm) t += 'media de TCGplayer' + (priceDate ? ' (' + fmtDay(priceDate) + ')' : '') + ' y Cardmarket' + (withCm < n ? ' (' + withCm + ' de ' + n + ')' : '');
    else t += 'TCGplayer' + (priceDate ? ' del ' + fmtDay(priceDate) : '');
    if(currency === 'EUR') t += ' · 1 $ = ' + EUR_RATE.toLocaleString('de-DE',{maximumFractionDigits:4}) + ' €';
    return t;
  }
  function ponerEstado(corto, completo, error){
    setStatus.textContent = corto;
    setStatus.title = completo || corto;
    setStatus.classList.toggle('error', !!error);
  }
  async function selectSet(code){
    const token = ++setToken;
    if(!code) return -1;
    const meta = gameSets(game).find(x=>x.code===code);
    ponerEstado('Cargando ' + (meta ? meta.label.split(':')[0] : code) + '…');
    showSkeleton(limit);
    try{
      const r = await fetchSet(code);
      const list = r.list.slice(0, limit);
      // las otras fuentes se consultan solo para las cartas que se van a mostrar
      await Promise.all([Consulta.otrosPrecios(list), rateReady]);
      if(token !== setToken) return -1;
      queriedAt = r.at; priceDate = r.date;
      cmDate = (list.find(c=>c.cmDate) || {}).cmDate || '';
      // copia nueva cada vez: los reversos por defecto según sea líder o no
      const backFor = c => game === 'op' ? (c.leader ? BACK_LEADER : BACK_NORMAL) : (GAME_BACKS[game] || null);
      const deck = list.map(c=>({front:c.front, alt:c.alt, thumb:c.thumb, back: backFor(c), name:c.name, id:c.id, precios:Object.assign({}, c.precios), price: avgPrice(c.precios)}));
      deck.sort((a, b)=>b.price - a.price);
      showDeck(deck, code);
      if(list.length) ponerEstado(statusCorto(list.length), statusText(list.length) + (limit > list.length ? ' Esta expansión solo tiene ' + list.length + ' cartas con precio.' : ''));
      else ponerEstado('Esta expansión aún no tiene cartas con precio en TCGplayer.');
      return list.length;
    }catch(err){
      if(token !== setToken) return -1;
      setSelect.value = activeSet;
      renderThumbs();
      ponerEstado('No se pudieron cargar las cartas. Elige la expansión otra vez para reintentarlo.',
        'No se pudieron cargar las cartas de ' + (meta ? meta.label.split(':')[0] : code) + ' (' + (err && err.message || err) + '). Elige la expansión otra vez para reintentarlo.', true);
      if(OBS) reintentarObs();
      return -1;
    }
  }
  const gameSelect = document.getElementById('gameSelect');
  async function loadGame(g, autoOpen){
    // al cambiar de juego se abre la expansión más reciente
    const token = ++setToken;
    game = g;
    setSelect.innerHTML = '';
    if(!SETS_BY_GAME[g]){
      ponerEstado('Consultando las expansiones de ' + GAME_NAMES[g] + '…');
      if(!cards.length) showSkeleton(limit);
      try{ SETS_BY_GAME[g] = await Consulta.expansiones(g); }
      catch(err){
        if(token !== setToken) return;
        ponerEstado('No se pudieron consultar las expansiones de ' + GAME_NAMES[g] + '. Refresca la página para reintentarlo.',
          'No se pudieron consultar las expansiones de ' + GAME_NAMES[g] + ' (' + (err && err.message || err) + '). Refresca la página para reintentarlo.', true);
        if(OBS) reintentarObs();
        return;
      }
      if(token !== setToken) return;
    }
    let parent = setSelect, lastGroup = null;
    gameSets(g).forEach(x=>{
      if(x.group && x.group !== lastGroup){
        parent = document.createElement('optgroup'); parent.label = x.group; setSelect.appendChild(parent); lastGroup = x.group;
      }
      const o = document.createElement('option');
      o.value = x.code; o.textContent = x.label;
      parent.appendChild(o);
    });
    ponerEstado('');
    if(!autoOpen) return;
    // las expansiones recién salidas pueden no tener precios aún: se abre la más reciente que sí los tenga
    for(const x of gameSets(g).slice(0, 8)){
      const n = await selectSet(x.code);
      if(n !== 0 || game !== g || setSelect.value !== x.code) break;
    }
  }
  gameSelect.addEventListener('change', ()=>loadGame(gameSelect.value, true));
  setSelect.addEventListener('change', ()=>selectSet(setSelect.value));

  // ---- Moneda ----
  const curSeg = document.getElementById('curSeg');
  curSeg.addEventListener('click', e=>{
    const b = e.target.closest('button'); if(!b || b.dataset.cur === currency) return;
    currency = b.dataset.cur;
    curSeg.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed', x===b ? 'true' : 'false'));
    renderThumbs();
    if(phase!=='flip') setPriceTag(current);
    if(activeSet && cards.length && !setStatus.classList.contains('error')) ponerEstado(statusCorto(cards.length), statusText(cards.length));
  });

  // ---- Número de cartas ----
  const limitSelect = document.getElementById('limitSelect');
  const limitCustom = document.getElementById('limitCustom');
  function setLimit(n){
    n = Math.max(1, Math.min(MAX_CARDS, Math.round(Number(n) || 10)));
    if(n === limit) return;
    limit = n;
    if(activeSet) selectSet(activeSet);
  }
  limitSelect.addEventListener('change', ()=>{
    const custom = limitSelect.value === 'custom';
    limitCustom.hidden = !custom;
    if(custom){ limitCustom.value = limit; limitCustom.focus(); limitCustom.select(); }
    else setLimit(limitSelect.value);
  });
  function applyCustom(){
    const n = Math.max(1, Math.min(MAX_CARDS, Math.round(Number(limitCustom.value) || limit)));
    limitCustom.value = n;
    setLimit(n);
  }
  limitCustom.addEventListener('change', applyCustom);
  limitCustom.addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); applyCustom(); } });

  // arrastre manual en pausa
  let dragging=false, sx=0, sy=0;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function down(x,y){ if(playing) return; dragging=true; sx=x; sy=y; card.style.transition='none'; }
  function move(x,y){
    if(!dragging) return;
    const ry = clamp((x-sx)*0.35,-22,22);
    const rx = clamp(-(y-sy)*0.35,-22,22);
    card.style.transform='rotateX('+rx+'deg) rotateY('+ry+'deg)';
    setLight(rx*0.4, ry*0.8);
  }
  function up(){
    if(!dragging) return;
    dragging=false;
    card.style.transition='transform .4s ease';
    card.style.transform='rotateX(0deg) rotateY(0deg)';
    setLight(0,0);
  }
  stage.addEventListener('mousedown', e=>down(e.clientX,e.clientY));
  window.addEventListener('mousemove', e=>move(e.clientX,e.clientY));
  window.addEventListener('mouseup', up);
  stage.addEventListener('touchstart', e=>{const t=e.touches[0];down(t.clientX,t.clientY);},{passive:true});
  stage.addEventListener('touchmove', e=>{const t=e.touches[0];move(t.clientX,t.clientY);},{passive:true});
  stage.addEventListener('touchend', up);

  // ---- Pestañas (en las maquetas con un panel cada vez); con flechas se pasa de una a otra ----
  const app = document.getElementById('app');
  const tabs = [...document.querySelectorAll('.pestanas [role=tab]')];
  function abrirPestana(nombre, foco){
    app.dataset.tab = nombre;
    tabs.forEach(t=>{ const si = t.dataset.tab === nombre; t.setAttribute('aria-selected', si); t.tabIndex = si ? 0 : -1; if(si && foco) t.focus(); });
  }
  tabs.forEach((t, k)=>{
    t.addEventListener('click', ()=>abrirPestana(t.dataset.tab));
    t.addEventListener('keydown', e=>{
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if(d){ e.preventDefault(); abrirPestana(tabs[(k + d + tabs.length) % tabs.length].dataset.tab, true); }
    });
  });

  // OBS sin red (o GitHub caído): se vuelve a intentar al minuto, en vez de quedarse con el error hasta la recarga de 6 horas
  let reintento = null;
  function reintentarObs(){ if(!reintento) reintento = setTimeout(()=>location.reload(), 60 * 1000); }

  updateButtons();
  renderThumbs();
  setFaces(0,0);

  if(OBS){
    document.documentElement.classList.add('obs');
    document.body.classList.add('obs');
    const g = GAME_NAMES[PARAMS.get('juego')] ? PARAMS.get('juego') : 'op';
    if(PARAMS.get('moneda') === 'USD') currency = 'USD';
    const n = Number(PARAMS.get('n')); if(n >= 1) limit = Math.min(MAX_CARDS, Math.round(n));
    // un brillo que no existe (enlace mal copiado) dejaba la carta sin ningún brillo: se queda el de siempre
    if(PARAMS.has('brillo') && document.querySelector('#holoPicker [data-holo="' + CSS.escape(PARAMS.get('brillo')) + '"]')) setHolo(PARAMS.get('brillo'));
    // enlaces antiguos sin foil=: el brillo en toda la carta, como entonces
    setFoil(PARAMS.get('foil') === 'propio' ? 'propio' : 'toda');
    if(PARAMS.has('relieve')){ const r = PARAMS.get('relieve'); setRelief(r in RELIEF_NAMES ? RELIEF_NAMES[r] : r); }
    if(PARAMS.has('int')) setIntensity(Math.max(0, Math.min(300, Number(PARAMS.get('int')) || 0)));
    gameSelect.value = g;
    // si la expansión del enlace ya no existe, se abre la más reciente
    loadGame(g, false).then(()=>{
      const exp = PARAMS.get('exp');
      if(exp && gameSets(g).some(x=>x.code === exp)) selectSet(exp); else loadGame(g, true);
    });
    // se vuelve a cargar cada 6 horas para coger los precios nuevos sin tocar OBS
    setTimeout(()=>location.reload(), 6 * 3600 * 1000);
  } else loadGame('op', true);
})();
