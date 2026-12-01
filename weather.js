(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const clock = get('local-time');
  const temperature = get('weather-temperature');
  const place = get('weather-place');
  const detail = get('weather-detail');
  const locate = get('use-location');
  const toggle = get('choose-city');
  const picker = get('city-picker');
  const form = get('city-form');
  const field = get('city-query');
  const status = get('city-status');
  const results = get('city-results');
  const clear = get('clear-location');
  const locationKey = 'study.weather.city.v1';
  const minute = 60000;
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const conditions = {
    0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
    56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
    77: 'Snow grains', 80: 'Light showers', 81: 'Rain showers', 82: 'Heavy showers',
    85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorms', 96: 'Thunderstorms with hail',
    99: 'Thunderstorms with hail',
  };
  let units = '°F';
  let timezone = deviceZone;
  let formatter;
  let lastClock = '';
  let lastWeather = 0;
  let forecastVersion = 0;
  let searchVersion = 0;
  let locatingVersion = 0;

  function validZone(zone) {
    if (!zone || typeof zone !== 'string') return false;
    try { new Intl.DateTimeFormat('en-US', { timeZone: zone }); return true; }
    catch { return false; }
  }
  function validLocation(value) {
    return typeof value?.name === 'string' && value.name.length > 0 && value.name.length <= 180 &&
      Number.isFinite(value.latitude) && Math.abs(value.latitude) <= 90 &&
      Number.isFinite(value.longitude) && Math.abs(value.longitude) <= 180;
  }
  function cleanLocation(value) {
    return {
      name: value.name, latitude: Number(value.latitude.toFixed(2)), longitude: Number(value.longitude.toFixed(2)),
      timezone: validZone(value.timezone) ? value.timezone : null, country: /^[A-Z]{2}$/.test(value.country || '') ? value.country : '',
    };
  }
  function savedCity() {
    try {
      const value = JSON.parse(localStorage.getItem(locationKey));
      return validLocation(value) ? cleanLocation(value) : null;
    } catch { return null; }
  }
  let selected = savedCity();
  function remember(location) {
    try {
      if (location) localStorage.setItem(locationKey, JSON.stringify(location));
      else localStorage.removeItem(locationKey);
    } catch { /* Storage can be disabled; the current session still works. */ }
  }
  function tickClock() {
    const now = new Date();
    const value = formatter.format(now);
    if (value !== lastClock) {
      clock.textContent = value;
      clock.dateTime = now.toISOString();
      lastClock = value;
    }
  }
  function setZone(zone) {
    timezone = validZone(zone) ? zone : deviceZone;
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    tickClock();
  }
  function showPlace() {
    if (!selected) {
      place.textContent = 'Device time · No weather location selected';
      return;
    }
    const date = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short', month: 'short', day: 'numeric' });
    place.textContent = `${selected.name} · ${date.format(new Date())}`;
  }
  async function getJSON(endpoint, params) {
    const url = new URL(endpoint);
    url.search = new URLSearchParams(params);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7500);
    try {
      const response = await fetch(url, { signal: controller.signal, referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error('Service unavailable');
      return await response.json();
    } finally { clearTimeout(timeout); }
  }
  async function refresh() {
    if (!selected) return;
    const version = ++forecastVersion;
    lastWeather = Date.now();
    try {
      const data = await getJSON('https://api.open-meteo.com/v1/forecast', {
        latitude: selected.latitude, longitude: selected.longitude, timezone: 'auto',
        current: 'temperature_2m,weather_code', temperature_unit: units === '°F' ? 'fahrenheit' : 'celsius',
      });
      if (version !== forecastVersion) return;
      if (!Number.isFinite(data.current?.temperature_2m) || data.current_units?.temperature_2m !== units) throw new Error('Invalid conditions');
      setZone(data.timezone || selected.timezone);
      showPlace();
      temperature.textContent = `${Math.round(data.current.temperature_2m)}${units}`;
      detail.textContent = conditions[data.current.weather_code] || 'Current conditions';
    } catch {
      if (version !== forecastVersion) return;
      temperature.textContent = '—';
      detail.textContent = 'Weather unavailable. The clock still works.';
    }
  }
  function choose(location, persist) {
    locatingVersion++;
    locate.disabled = false;
    forecastVersion++;
    selected = location;
    if (persist) remember(location);
    clear.hidden = !savedCity();
    setZone(location?.timezone);
    showPlace();
    units = location?.country === 'US' || (!location?.country && /-US$/i.test(navigator.language)) ? '°F' : '°C';
    temperature.textContent = '—';
    detail.textContent = location ? 'Checking current weather…' : '';
    if (location) refresh();
  }
  function setPicker(open) {
    picker.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Close city search' : 'Find a city';
    if (open) field.focus();
    else {
      searchVersion++;
      status.textContent = '';
      results.replaceChildren();
      toggle.focus();
    }
  }
  toggle.addEventListener('click', () => setPicker(picker.hidden));
  clear.addEventListener('click', () => {
    choose(null, true);
    status.textContent = 'Saved city cleared.';
    field.focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const query = field.value.trim();
    if (query.length < 2) {
      status.textContent = 'Enter a city or postal code.';
      return;
    }
    const version = ++searchVersion;
    status.textContent = 'Looking up places…';
    results.replaceChildren();
    try {
      const data = await getJSON('https://geocoding-api.open-meteo.com/v1/search', { name: query, count: 6, language: 'en', format: 'json' });
      if (version !== searchVersion) return;
      const matches = Array.isArray(data.results) ? data.results.filter(validLocation).slice(0, 6) : [];
      for (const match of matches) {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.className = 'location-button';
        button.type = 'button';
        const name = [...new Set([match.name, match.admin1, match.country].filter(part => typeof part === 'string' && part))].join(', ');
        button.textContent = name;
        button.addEventListener('click', () => {
          choose(cleanLocation({ ...match, name, country: match.country_code }), true);
          field.value = '';
          setPicker(false);
        });
        item.append(button);
        results.append(item);
      }
      status.textContent = matches.length ? 'Choose the matching city.' : 'No matching places. Try a city and state, or a postal code.';
    } catch {
      if (version === searchVersion) status.textContent = 'City search is unavailable right now. Try again later.';
    }
  });
  locate.addEventListener('click', () => {
    if (!navigator.geolocation) return;
    const version = ++locatingVersion;
    locate.disabled = true;
    detail.textContent = 'Waiting for location permission…';
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (version !== locatingVersion) return;
      choose(cleanLocation({ name: 'Current location', latitude: coords.latitude, longitude: coords.longitude }), false);
    }, () => {
      if (version !== locatingVersion) return;
      locate.disabled = false;
      detail.textContent = 'Could not use your location. You can choose a city instead.';
    }, { enableHighAccuracy: false, timeout: 8500, maximumAge: 10 * minute });
  });

  locate.hidden = !navigator.geolocation;
  toggle.hidden = false;
  choose(selected, false);
  setInterval(tickClock, 1000);
  // Avoid calls in background tabs; refresh when the visitor comes back.
  function refreshIfOld() {
    if (selected && !document.hidden && Date.now() - lastWeather >= 15 * minute) refresh();
  }
  setInterval(refreshIfOld, minute);
  document.addEventListener('visibilitychange', () => { tickClock(); showPlace(); refreshIfOld(); });
})();
