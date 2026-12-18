(() => {
  const data = window.GEOLEARN_DATA;
  const locations = data?.locations || [];
  let round = 0;
  let score = 0;
  const roundResults = [];
  let guessMap;
  let panorama;
  let guessMarker = null;
  let answerMarker = null;
  let answerLine = null;
  let guessPosition = null;
  let resultShown = false;

  const byId = (id) => document.getElementById(id);
  const mapCard = byId('guess-map-card');
  const resultPanel = byId('result-panel');
  const guessButton = byId('guess-button');

  function beep(frequency = 520, duration = 0.07) {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.07, context.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(); oscillator.stop(context.currentTime + duration + 0.02);
      oscillator.onended = () => context.close();
    } catch (_) {  }
  }

  function distanceKm(a, b) {
    const rad = (value) => value * Math.PI / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  function calculatePoints(distance) {
    return Math.round(5000 * Math.exp(-distance / 2500));
  }

  function pinIcon(color) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 30 40"><path d="M15 1C7.3 1 1 7.2 1 15c0 10 14 24 14 24s14-14 14-24C29 7.2 22.7 1 15 1Z" fill="${color}" stroke="#fff" stroke-width="2"/><circle cx="15" cy="15" r="4.5" fill="#fff"/></svg>`;
    return L.divIcon({
      className: 'geolearn-pin',
      html: svg,
      iconSize: [30, 40],
      iconAnchor: [15, 39]
    });
  }

  function addPin(position, color) {
    return L.marker([position.lat, position.lng], {
      icon: pinIcon(color),
      keyboard: false,
      riseOnHover: true
    }).addTo(guessMap);
  }

  function clearMapMarkers() {
    [guessMarker, answerMarker].forEach((marker) => {
      if (marker) guessMap.removeLayer(marker);
    });
    if (answerLine) guessMap.removeLayer(answerLine);
    guessMarker = null;
    answerMarker = null;
    answerLine = null;
  }

  function renderLesson(target) {
    const container = byId('lesson-text');
    container.replaceChildren();

    const lesson = target.lesson || {};
    const intro = document.createElement('p');
    intro.className = 'lesson-intro';
    intro.textContent = lesson.intro || 'K této lokalitě zatím není připravené podrobnější vysvětlení.';
    container.appendChild(intro);

    if (Array.isArray(lesson.facts) && lesson.facts.length) {
      const facts = document.createElement('div');
      facts.className = 'lesson-facts';
      lesson.facts.forEach((fact) => {
        const item = document.createElement('div');
        item.className = 'lesson-fact';
        const label = document.createElement('span');
        label.textContent = fact.label;
        const value = document.createElement('strong');
        value.textContent = fact.value;
        item.append(label, value);
        facts.appendChild(item);
      });
      container.appendChild(facts);
    }

    if (Array.isArray(lesson.sections)) {
      lesson.sections.forEach((section) => {
        const article = document.createElement('article');
        article.className = 'lesson-section';
        const heading = document.createElement('h3');
        heading.textContent = section.title;
        const paragraph = document.createElement('p');
        paragraph.textContent = section.text;
        article.append(heading, paragraph);
        container.appendChild(article);
      });
    }
  }

  function loadRound() {
    const target = locations[round];
    if (!target) return;
    guessPosition = null;
    resultShown = false;
    clearMapMarkers();
    resultPanel.classList.add('hidden');
    mapCard.classList.remove('is-result');
    guessButton.classList.remove('hidden');
    guessButton.disabled = true;
    byId('explain-button').textContent = 'Geografické vysvětlení';
    byId('map-caption').textContent = 'TVOJ TIP · NAJEĎ PRO ZVĚTŠENÍ';
    byId('round-label').textContent = `KOLO ${round + 1} / ${locations.length}`;
    byId('score-label').textContent = `${score.toLocaleString('cs-CZ')} BODŮ`;
    byId('game-hint').textContent = 'Prohlédni si panorama a označ odhad na mapě.';

    panorama.setPosition({lat: target.lat, lng: target.lng});
    panorama.setPov({heading: 0, pitch: 0});
    guessMap.setView([20, 0], 1, {animate: false});
  }

  function submitGuess() {
    if (!guessPosition || resultShown) return;
    beep(690, 0.12);
    resultShown = true;
    const target = locations[round];
    const targetPosition = {lat: target.lat, lng: target.lng};
    const distance = distanceKm(guessPosition, targetPosition);
    const points = calculatePoints(distance);
    score += points;
    roundResults.push({
      city: target.city,
      country: target.country,
      distance,
      points
    });

    answerMarker = addPin(targetPosition, '#65d6ad');
    answerLine = L.polyline(
      [[guessPosition.lat, guessPosition.lng], [targetPosition.lat, targetPosition.lng]],
      {color: '#f06b62', opacity: 0.9, weight: 3, dashArray: '8 8'}
    ).addTo(guessMap);

    const bounds = L.latLngBounds(
      [guessPosition.lat, guessPosition.lng],
      [targetPosition.lat, targetPosition.lng]
    );
    guessMap.fitBounds(bounds.pad(0.24), {maxZoom: 5, animate: true});

    mapCard.classList.add('is-result');
    byId('map-caption').textContent = 'ČERVENÁ · TVŮJ TIP  /  ZELENÁ · SPRÁVNÉ MÍSTO';
    byId('result-title').textContent = `${target.city}, ${target.country}`;
    byId('result-distance').textContent = `Byl/a jsi ${distance.toLocaleString('cs-CZ', {maximumFractionDigits: 1})} km daleko · ${points.toLocaleString('cs-CZ')} bodů`;
    renderLesson(target);
    byId('lesson-text').classList.add('hidden');
    resultPanel.classList.remove('hidden');
    guessButton.classList.add('hidden');
    byId('score-label').textContent = `${score.toLocaleString('cs-CZ')} BODŮ`;
    byId('game-hint').textContent = 'Hotovo! Prohlédni si správnou polohu a geografické vysvětlení.';
    byId('next-button').textContent = round + 1 < locations.length ? 'Další kolo' : 'Zobrazit vyhodnocení';
    window.setTimeout(() => guessMap.invalidateSize(), 260);
  }

  function showFinalSummary() {
    const summary = byId('final-summary');
    const maximum = locations.length * 5000;
    const percent = maximum ? Math.round(score / maximum * 100) : 0;
    const average = locations.length ? Math.round(score / locations.length) : 0;
    const averageDistance = roundResults.length
      ? roundResults.reduce((sum, item) => sum + item.distance, 0) / roundResults.length
      : 0;

    let message = 'Každé další kolo ti pomůže zlepšit odhad.';
    if (percent >= 90) message = 'Skvělá orientace! Svět máš opravdu dobře v oku.';
    else if (percent >= 75) message = 'Velmi dobrý výsledek. Většinu lokalit jsi odhadl/a přesně.';
    else if (percent >= 55) message = 'Dobrý základ. Zkus si všímat podnebí, vegetace a okolní krajiny.';

    byId('final-score').textContent = score.toLocaleString('cs-CZ');
    byId('final-maximum').textContent = `${maximum.toLocaleString('cs-CZ')} bodů`;
    byId('final-percent').textContent = `${percent} %`;
    byId('final-average').textContent = `${average.toLocaleString('cs-CZ')} bodů`;
    byId('final-distance').textContent = `${averageDistance.toLocaleString('cs-CZ', {maximumFractionDigits: 1})} km`;
    byId('final-message').textContent = message;

    const list = byId('final-rounds');
    list.replaceChildren();
    roundResults.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'final-round-row';
      const number = document.createElement('span');
      number.className = 'final-round-number';
      number.textContent = String(index + 1).padStart(2, '0');
      const place = document.createElement('strong');
      place.className = 'final-round-place';
      place.textContent = `${item.city}, ${item.country}`;
      const distance = document.createElement('span');
      distance.className = 'final-round-distance';
      distance.textContent = `${item.distance.toLocaleString('cs-CZ', {maximumFractionDigits: 1})} km`;
      const points = document.createElement('b');
      points.className = 'final-round-points';
      points.textContent = `${item.points.toLocaleString('cs-CZ')} b.`;
      row.append(number, place, distance, points);
      list.appendChild(row);
    });

    byId('panorama').classList.add('hidden');
    byId('game-vignette').classList.add('hidden');
    byId('menu-toggle').classList.add('hidden');
    document.querySelector('.game-topline').classList.add('hidden');
    byId('game-hint').classList.add('hidden');
    mapCard.classList.add('hidden');
    guessButton.classList.add('hidden');
    resultPanel.classList.add('hidden');
    document.querySelector('.map-source-note').classList.add('hidden');
    summary.classList.remove('hidden');
  }

  function nextRound() {
    round += 1;
    if (round >= locations.length) {
      showFinalSummary();
      return;
    }
    loadRound();
  }

  window.initGeoLearn = function initGeoLearn() {
    if (!locations.length || !window.L) return;
    const first = locations[0];

    panorama = new google.maps.StreetViewPanorama(byId('panorama'), {
      position: {lat: first.lat, lng: first.lng},
      pov: {heading: 0, pitch: 0},
      addressControl: false,
      showRoadLabels: false,
      fullscreenControl: true,
      motionTracking: false,
      clickToGo: true,
      linksControl: true,
      panControl: true,
      zoomControl: true
    });

    const mapLatitudeLimit = 85.05112878;
    const mapWorldBounds = L.latLngBounds(
      [-mapLatitudeLimit, -540],
      [mapLatitudeLimit, 540]
    );

    guessMap = L.map('guess-map', {
      center: [20, 0],
      zoom: 1,
      minZoom: 1,
      maxZoom: 18,
      zoomControl: false,
      scrollWheelZoom: true,
      worldCopyJump: true,
      maxBounds: mapWorldBounds,
      maxBoundsViscosity: 0.85,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      attributionControl: true
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      minZoom: 1,
      maxZoom: 19,
      noWrap: false,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
    }).addTo(guessMap);

    const zoomControl = L.control.zoom({position: 'bottomright'}).addTo(guessMap);
    const zoomInButton = zoomControl.getContainer().querySelector('.leaflet-control-zoom-in');
    const zoomOutButton = zoomControl.getContainer().querySelector('.leaflet-control-zoom-out');
    if (zoomInButton) { zoomInButton.title = 'Přiblížit mapu'; zoomInButton.setAttribute('aria-label', 'Přiblížit mapu'); }
    if (zoomOutButton) { zoomOutButton.title = 'Oddálit mapu'; zoomOutButton.setAttribute('aria-label', 'Oddálit mapu'); }

    guessMap.on('click', (event) => {
      if (resultShown) return;
      guessPosition = {lat: event.latlng.lat, lng: event.latlng.lng};
      if (guessMarker) guessMarker.setLatLng(event.latlng);
      else guessMarker = addPin(guessPosition, '#f05b54');
      guessButton.disabled = false;
      beep(430, 0.055);
    });
    mapCard.addEventListener('mouseenter', () => {
      window.setTimeout(() => guessMap.invalidateSize({pan: false}), 260);
    });
    mapCard.addEventListener('transitionend', () => {
      guessMap.invalidateSize({pan: false});
    });

    guessButton.addEventListener('click', submitGuess);
    byId('explain-button').addEventListener('click', () => {
      const lesson = byId('lesson-text');
      lesson.classList.toggle('hidden');
      byId('explain-button').textContent = lesson.classList.contains('hidden')
        ? 'Geografické vysvětlení'
        : 'Skrýt vysvětlení';
      beep(560, 0.05);
    });
    byId('next-button').addEventListener('click', nextRound);
    byId('summary-again').addEventListener('click', () => window.location.reload());
    byId('summary-home').addEventListener('click', () => { window.location.href = '/'; });
    byId('menu-toggle').addEventListener('click', () => byId('side-menu').classList.add('open'));
    byId('menu-close').addEventListener('click', () => byId('side-menu').classList.remove('open'));
    loadRound();
    window.setTimeout(() => guessMap.invalidateSize(), 100);
  };
})();
