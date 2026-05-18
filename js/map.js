(function () {
  const RADAR_INTERVAL_MS = 920;
  const RADAR_TRANSITION_MS = 620;
  const CLOUD_OPACITY_SCALE = d3.scaleLinear().domain([35, 100]).range([0.035, 0.22]).clamp(true);
  const RAIN_OPACITY_SCALE = d3.scaleLinear().domain([0, 8]).range([0, 0.9]).clamp(true);
  const RAIN_STREAK_OPACITY_SCALE = d3.scaleLinear().domain([0, 8]).range([0.24, 0.86]).clamp(true);
  const CLOUD_RADIUS_SCALE = d3.scaleSqrt().domain([35, 100]).range([28, 92]).clamp(true);
  const RAIN_RADIUS_SCALE = d3.scaleSqrt().domain([0, 12]).range([16, 70]).clamp(true);
  const BLOB_SHAPE_CACHE = new Map();

  let svg;
  let mapGroup;
  let zoomGroup;
  let countyLayer;
  let cloudLayer;
  let borderLayer;
  let cityLayer;
  let path;
  let countyFeatures = [];
  let croatiaFeatureCollection;
  let weatherData;
  let selectedCityId = AppConfig.defaultCityId;
  let selectedMetric = AppConfig.defaultMetric;
  let handlersRef;
  let projection;
  let zoomBehavior;
  let radarEnabled = true;
  let radarTimer = null;
  let radarPlaying = false;
  let radarFrameIndices = [];
  let radarFramePosition = 0;
  let radarFramesByDate = new Map();
  let radarDateKeys = [];
  let selectedRadarDate = null;
  let resizeFrame = null;
  let resumeRadarAfterMove = false;

  async function initMap(data, handlers) {
    weatherData = data;
    handlersRef = handlers;
    countyFeatures = await loadCountyFeatures();

    svg = d3.select("#weatherMap")
      .append("svg")
      .attr("class", "croatia-svg")
      .attr("role", "img")
      .attr("aria-label", "D3 karta Hrvatske po zupanijama");

    zoomGroup = svg.append("g").attr("class", "map-zoom-layer");
    mapGroup = zoomGroup.append("g").attr("class", "weather-layer");
    countyLayer = mapGroup.append("g").attr("class", "county-layer");
    cloudLayer = mapGroup.append("g").attr("class", "cloud-layer");
    borderLayer = mapGroup.append("g").attr("class", "border-layer");
    cityLayer = mapGroup.append("g").attr("class", "city-layer");

    const defs = svg.append("defs");
    defs.append("filter")
      .attr("id", "cloudBlur")
      .attr("x", "-16%")
      .attr("y", "-16%")
      .attr("width", "132%")
      .attr("height", "132%")
      .append("feGaussianBlur")
      .attr("stdDeviation", 3.5);
    defs.append("clipPath")
      .attr("id", "croatiaClip")
      .append("path")
      .attr("class", "croatia-clip-path");

    cloudLayer.attr("clip-path", "url(#croatiaClip)");

    zoomBehavior = d3.zoom()
      .scaleExtent([1, 7])
      .on("start", () => {
        if (!radarEnabled) return;
        resumeRadarAfterMove = radarPlaying;
        pauseRadarTimerForMove();
        cloudLayer.classed("radar-moving", true);
      })
      .on("zoom", (event) => {
        zoomGroup.attr("transform", event.transform);
      })
      .on("end", () => {
        cloudLayer.classed("radar-moving", false);
        if (resumeRadarAfterMove) {
          resumeRadarAfterMove = false;
          startRadarTimer();
        }
      });

    svg.call(zoomBehavior);

    buildRadarFrames();
    populateRadarControls();
    d3.select(".radar-control").attr("hidden", null);
    d3.select("#radarTime").text(currentRadarLabel());
    d3.select("#radarToggle")
      .attr("aria-pressed", "true")
      .text("Ukljucen");
    setRadarPlaybackButton();

    render();
    notifyFrameChange();
    window.addEventListener("resize", scheduleRender);
    AppUtils.buildLegend(selectedMetric);
  }

  async function loadCountyFeatures() {
    const topology = await d3.json("data/croatia-counties.geojson");
    if (topology.type === "Topology") {
      const objectKey = topology.objects.croatia ? "croatia" : Object.keys(topology.objects)[0];
      croatiaFeatureCollection = topojson.feature(topology, topology.objects[objectKey]);
      return croatiaFeatureCollection.features;
    }
    croatiaFeatureCollection = topology;
    return topology.features;
  }

  function updateCroatiaClip() {
    if (!croatiaFeatureCollection || !path) return;
    svg.select(".croatia-clip-path")
      .attr("d", path(croatiaFeatureCollection));
  }

  function render() {
    if (!countyFeatures.length || !svg) return;

    const container = document.querySelector("#weatherMap");
    const width = container.clientWidth;
    const height = container.clientHeight;

    svg
      .attr("width", width)
      .attr("height", height)
      .attr("viewBox", `0 0 ${width} ${height}`);

    projection = d3.geoMercator()
      .fitExtent([[34, 26], [width - 34, height - 34]], {
        type: "FeatureCollection",
        features: countyFeatures
      });

    path = d3.geoPath(projection);
    updateCroatiaClip();
    drawCounties();
    drawCloudRadar(false);
    drawBorders();
    drawCities();
  }

  function scheduleRender() {
    if (resizeFrame) return;
    resizeFrame = window.requestAnimationFrame(() => {
      resizeFrame = null;
      render();
    });
  }

  function drawCounties() {
    const countiesById = new Map(
      DataService.aggregateCountiesAtIndex(weatherData.cities, currentRadarIndex())
        .map((county) => [county.countyId, county])
    );
    const color = AppUtils.metricColorScale(selectedMetric);
    const metric = AppConfig.metrics[selectedMetric];

    countyLayer.selectAll("path.county")
      .data(countyFeatures, (feature) => feature.properties.id)
      .join("path")
      .attr("class", (feature) => {
        const county = countiesById.get(feature.properties.id);
        const isSelected = county && county.cities.some((city) => city.id === selectedCityId);
        return `county${isSelected ? " selected-county" : ""}`;
      })
      .attr("d", path)
      .attr("fill", (feature) => {
        const county = countiesById.get(feature.properties.id);
        return county ? color(county.current[selectedMetric]) : "#dbe3e7";
      })
      .on("mousemove", (event, feature) => {
        const county = countiesById.get(feature.properties.id);
        const value = county ? county.current[selectedMetric] : null;
        AppUtils.showTooltip(event, `
          <strong>${feature.properties.NAME_1}</strong>
          ${metric.label}: ${AppUtils.formatNumber(value)} ${metric.unit}<br>
          Klik odabire zupaniju<br>
          Gradovi u uzorku: ${county ? county.cities.map((city) => city.name).join(", ") : "nema"}
        `);
      })
      .on("mouseleave", AppUtils.hideTooltip)
      .on("click", (event, feature) => {
        const county = countiesById.get(feature.properties.id);
        if (county && county.cities[0]) {
          selectedCityId = county.cities[0].id;
          handlersRef.onCitySelect(selectedCityId);
          zoomToFeature(feature);
          drawCounties();
          drawCloudRadar();
          drawBorders();
          drawCities();
        }
      });
  }

  function drawBorders() {
    borderLayer.selectAll("path.county-border")
      .data(countyFeatures, (feature) => feature.properties.id)
      .join("path")
      .attr("class", "county-border")
      .attr("d", path);
  }

  function drawCities() {
    const color = AppUtils.metricColorScale(selectedMetric);
    const frameIndex = currentRadarIndex();

    const cityNodes = cityLayer.selectAll("g.city")
      .data(weatherData.cities, (city) => city.id)
      .join((enter) => {
        const group = enter.append("g").attr("class", "city");
        group.append("circle").attr("class", "city-point").attr("r", 5.5);
        group.append("text").attr("class", "city-label");
        return group;
      })
      .attr("transform", (city) => {
        const point = projection([city.lon, city.lat]);
        return `translate(${point[0]},${point[1]})`;
      })
      .on("mousemove", (event, city) => {
        const snapshot = DataService.getCitySnapshot(city, frameIndex);
        AppUtils.showTooltip(event, `
          <strong>${city.name}</strong>
          ${AppUtils.formatNumber(snapshot.temperature)} °C<br>
          Zupanija: ${city.county}<br>
          Vlaga: ${AppUtils.formatNumber(snapshot.humidity, 0)} %<br>
          Oborine: ${AppUtils.formatNumber(snapshot.precipitation)} mm
        `);
      })
      .on("mouseleave", AppUtils.hideTooltip)
      .on("click", (event, city) => {
        event.stopPropagation();
        selectedCityId = city.id;
        handlersRef.onCitySelect(city.id);
        zoomToCity(city);
        drawCounties();
        drawCloudRadar();
        drawBorders();
        drawCities();
      });

    cityNodes.select("circle")
      .classed("selected", (city) => city.id === selectedCityId)
      .attr("fill", (city) => color(DataService.getCitySnapshot(city, frameIndex)[selectedMetric]));

    cityNodes.select("text")
      .attr("x", (city) => (city.labelOffset ? city.labelOffset[0] : 8))
      .attr("y", (city) => (city.labelOffset ? city.labelOffset[1] : 4))
      .attr("text-anchor", (city) => city.labelAnchor || "start")
      .text((city) => city.name);
  }

  function buildRadarFrames() {
    const referenceCity = weatherData.cities[0];
    const times = referenceCity.hourly.time;
    radarFramesByDate = d3.group(
      times.map((time, index) => ({ time, index })),
      (row) => dateKey(row.time)
    );
    radarDateKeys = Array.from(radarFramesByDate.keys()).sort();

    const now = Date.now();
    const closestIndex = d3.leastIndex(times, (time) => Math.abs(new Date(time).getTime() - now));
    selectedRadarDate = dateKey(times[closestIndex]) || radarDateKeys[0];
    selectRadarDateFrames(selectedRadarDate, closestIndex);
  }

  function populateRadarControls() {
    d3.select("#radarDateSelect")
      .selectAll("option")
      .data(radarDateKeys)
      .join("option")
      .attr("value", (key) => key)
      .text(formatRadarDate);

    d3.select("#radarHourSelect")
      .selectAll("option")
      .data(d3.range(24).map((hour) => String(hour).padStart(2, "0")))
      .join("option")
      .attr("value", (hour) => hour)
      .text((hour) => hour);

    d3.select("#radarMinuteSelect")
      .selectAll("option")
      .data(["00", "15", "30", "45"])
      .join("option")
      .attr("value", (minute) => minute)
      .text((minute) => minute);

    syncRadarControls();
  }

  function selectRadarDateFrames(date, preferredIndex) {
    selectedRadarDate = date;
    radarFrameIndices = (radarFramesByDate.get(date) || []).map((row) => row.index);
    if (!radarFrameIndices.length) {
      radarFramePosition = 0;
      return;
    }

    const matchingPosition = preferredIndex === undefined
      ? 0
      : radarFrameIndices.findIndex((index) => index >= preferredIndex);
    radarFramePosition = matchingPosition >= 0 ? matchingPosition : 0;
  }

  function dateKey(time) {
    return String(time || "").slice(0, 10);
  }

  function currentRadarIndex() {
    if (!radarFrameIndices.length) return 0;
    return radarFrameIndices[radarFramePosition] || 0;
  }

  function currentRadarLabel() {
    const time = weatherData.cities[0].hourly.time[currentRadarIndex()];
    return time ? formatRadarTime(time) : "Nema framea";
  }

  function formatRadarTime(time) {
    return new Intl.DateTimeFormat("hr-HR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date(time));
  }

  function formatRadarDate(key) {
    const [year, month, day] = key.split("-");
    return `${day}.${month}.${year}`;
  }

  function formatRadarTimeInput(time) {
    return String(time || "").slice(11, 16);
  }

  function drawCloudRadar(animate = true) {
    if (!cloudLayer || !projection) return;

    const frameIndex = currentRadarIndex();
    const masses = radarEnabled ? buildWeatherMasses(frameIndex) : [];

    const cloudNodes = cloudLayer.selectAll("g.cloud-cell")
      .data(masses, (row) => row.id)
      .join(
        (enter) => {
          const group = enter.append("g")
            .attr("class", "cloud-cell")
            .attr("transform", (row) => `translate(${row.x},${row.y})`);
          group.append("path")
            .attr("class", "cloud-blob")
            .attr("d", (row) => row.cloudPath);
          group.append("path")
            .attr("class", "rain-core")
            .attr("d", (row) => row.rainPath);
          group.append("path").attr("class", "rain-band");
          return group;
        },
        (update) => update,
        (exit) => exit.transition().duration(250).style("opacity", 0).remove()
      );

    const transitionDuration = animate ? RADAR_TRANSITION_MS : 0;

    cloudNodes
      .interrupt()
      .transition()
      .duration(transitionDuration)
      .attr("transform", (row) => `translate(${row.x},${row.y})`);

    cloudNodes.select(".cloud-blob")
      .interrupt()
      .transition()
      .duration(transitionDuration)
      .attr("opacity", (row) => row.cloudOpacity);

    cloudNodes.select(".rain-core")
      .attr("d", (row) => row.rainPath)
      .interrupt()
      .transition()
      .duration(transitionDuration)
      .attr("opacity", (row) => row.rainOpacity);

    cloudNodes.select(".rain-band")
      .attr("d", (row) => row.rainBandPath)
      .interrupt()
      .transition()
      .duration(transitionDuration)
      .attr("opacity", (row) => row.rainBandOpacity);

    cloudNodes
      .on("mousemove", (event, row) => {
        AppUtils.showTooltip(event, `
          <strong>${row.city.name}</strong>
          Naoblaka: ${AppUtils.formatNumber(row.cloudCover, 0)} %<br>
          Oborine: ${AppUtils.formatNumber(row.precipitation)} mm<br>
          Vjetar: ${AppUtils.formatNumber(row.wind)} km/h
        `);
      })
      .on("mouseleave", AppUtils.hideTooltip);

    d3.select("#radarTime").text(currentRadarLabel());
  }

  function buildWeatherMasses(frameIndex) {
    const masses = [];

    weatherData.cities.forEach((city, cityIndex) => {
      const cloudCover = city.hourly.cloudCover[frameIndex] || 0;
      const precipitation = city.hourly.precipitation[frameIndex] || 0;
      const hasRain = precipitation > 0.05;
      const hasVisibleCloud = cloudCover >= 38;
      if (!hasRain && !hasVisibleCloud) return;

      const wind = city.hourly.wind[frameIndex] || 0;
      const windDirection = city.hourly.windDirection[frameIndex] || city.current.windDirection || 225;
      const point = projection([city.lon, city.lat]);
      const offset = windOffset(windDirection, wind, frameIndex);
      const count = hasRain ? (precipitation >= 3 ? 2 : 1) : (cloudCover >= 76 ? 2 : 1);
      const baseRadius = hasRain ? RAIN_RADIUS_SCALE(Math.max(precipitation, 0.4)) : CLOUD_RADIUS_SCALE(cloudCover);

      d3.range(count).forEach((blobIndex) => {
        const angle = deterministicNoise(cityIndex, blobIndex, frameIndex, 1) * Math.PI * 2;
        const spread = baseRadius * (hasRain ? 0.28 : 0.18) * deterministicNoise(cityIndex, blobIndex, frameIndex, 2);
        const x = point[0] + offset.x + Math.cos(angle) * spread;
        const y = point[1] + offset.y + Math.sin(angle) * spread * 0.62;
        const radius = baseRadius * (0.9 + deterministicNoise(cityIndex, blobIndex, frameIndex, 3) * 0.36);
        const rainRadius = hasRain ? RAIN_RADIUS_SCALE(precipitation) * (0.95 + deterministicNoise(cityIndex, blobIndex, frameIndex, 4) * 0.28) : 0;

        masses.push({
          id: `${city.id}-${blobIndex}`,
          city,
          x,
          y,
          cloudCover,
          precipitation,
          wind,
          windDirection,
          cloudPath: cachedBlobPath(radius, radius * 0.62, cityIndex, blobIndex, 9),
          rainPath: precipitation > 0 ? cachedBlobPath(Math.max(5, rainRadius), Math.max(4, rainRadius * 0.72), cityIndex, blobIndex, 19) : "",
          rainBandPath: precipitation > 0 ? rainBandPath(Math.max(12, rainRadius), cityIndex, blobIndex) : "",
          cloudOpacity: hasRain ? Math.min(0.18, CLOUD_OPACITY_SCALE(Math.max(cloudCover, 64))) : CLOUD_OPACITY_SCALE(cloudCover),
          rainOpacity: RAIN_OPACITY_SCALE(precipitation),
          rainBandOpacity: precipitation > 0 ? RAIN_STREAK_OPACITY_SCALE(precipitation) : 0
        });
      });
    });

    return masses
      .sort((a, b) => d3.descending(a.precipitation, b.precipitation))
      .slice(0, 42);
  }

  function cachedBlobPath(rx, ry, cityIndex, blobIndex, salt) {
    const roundedRx = Math.round(rx / 3) * 3;
    const roundedRy = Math.round(ry / 3) * 3;
    const cacheKey = `${roundedRx}:${roundedRy}:${cityIndex}:${blobIndex}:${salt}`;
    if (!BLOB_SHAPE_CACHE.has(cacheKey)) {
      BLOB_SHAPE_CACHE.set(cacheKey, organicBlobPath(roundedRx, roundedRy, cityIndex, blobIndex, salt));
    }
    return BLOB_SHAPE_CACHE.get(cacheKey);
  }

  function organicBlobPath(rx, ry, cityIndex, blobIndex, salt) {
    const points = d3.range(14).map((step) => {
      const angle = (step / 14) * Math.PI * 2;
      const wobble = 0.78 + deterministicNoise(cityIndex, blobIndex, 0, salt + step) * 0.42;
      return [
        Math.cos(angle) * rx * wobble,
        Math.sin(angle) * ry * wobble
      ];
    });

    return d3.line()
      .curve(d3.curveCatmullRomClosed.alpha(0.75))(points);
  }

  function rainBandPath(radius, cityIndex, blobIndex) {
    const spacing = Math.max(8, radius * 0.26);
    const height = Math.max(16, radius * 0.7);
    const lines = d3.range(-2, 3).map((index) => {
      const x = index * spacing + deterministicNoise(cityIndex, blobIndex, 0, 80 + index) * 4;
      return `M${x},${-height * 0.45}l${-height * 0.24},${height}`;
    });
    return lines.join("");
  }

  function deterministicNoise(cityIndex, blobIndex, frameIndex, salt) {
    const value = Math.sin((cityIndex + 1) * 12.9898 + (blobIndex + 1) * 78.233 + (frameIndex + 1) * 0.719 + salt * 37.719) * 43758.5453;
    return value - Math.floor(value);
  }

  function windOffset(windDirection, wind, frameIndex) {
    const movementDirection = (windDirection + 180) * Math.PI / 180;
    const pulse = Math.sin(frameIndex * 0.32) * 8;
    const distance = Math.min(34, wind * 0.75 + pulse);
    return {
      x: Math.sin(movementDirection) * distance,
      y: -Math.cos(movementDirection) * distance
    };
  }

  function zoomToFeature(feature) {
    const bounds = path.bounds(feature);
    const width = Number(svg.attr("width"));
    const height = Number(svg.attr("height"));
    const dx = bounds[1][0] - bounds[0][0];
    const dy = bounds[1][1] - bounds[0][1];
    const x = (bounds[0][0] + bounds[1][0]) / 2;
    const y = (bounds[0][1] + bounds[1][1]) / 2;
    const scale = Math.max(1, Math.min(5.5, 0.72 / Math.max(dx / width, dy / height)));
    const translate = [width / 2 - scale * x, height / 2 - scale * y];

    svg.transition()
      .duration(550)
      .call(
        zoomBehavior.transform,
        d3.zoomIdentity.translate(translate[0], translate[1]).scale(scale)
      );
  }

  function zoomToCity(city) {
    const point = projection([city.lon, city.lat]);
    const width = Number(svg.attr("width"));
    const height = Number(svg.attr("height"));
    const scale = 4.2;
    const translate = [width / 2 - scale * point[0], height / 2 - scale * point[1]];

    svg.transition()
      .duration(550)
      .call(
        zoomBehavior.transform,
        d3.zoomIdentity.translate(translate[0], translate[1]).scale(scale)
      );
  }

  function setMetric(metricKey) {
    selectedMetric = metricKey;
    AppUtils.buildLegend(metricKey);
    drawCounties();
    drawCloudRadar();
    drawBorders();
    drawCities();
  }

  function setSelectedCity(cityId) {
    selectedCityId = cityId;
    drawCounties();
    drawCloudRadar();
    drawBorders();
    drawCities();
  }

  function previousRadarFrame() {
    if (!radarFrameIndices.length) return;
    stopRadarTimer();
    radarFramePosition = Math.max(0, radarFramePosition - 1);
    syncRadarControls();
    notifyFrameChange();
    drawCloudRadar();
    drawCounties();
    drawCities();
  }

  function nextRadarFrame() {
    if (!radarFrameIndices.length) return;
    stopRadarTimer();
    radarFramePosition = Math.min(radarFrameIndices.length - 1, radarFramePosition + 1);
    syncRadarControls();
    notifyFrameChange();
    drawCloudRadar();
    drawCounties();
    drawCities();
  }

  function toggleRadar() {
    radarEnabled = !radarEnabled;
    d3.select("#radarToggle")
      .attr("aria-pressed", radarEnabled ? "true" : "false")
      .text(radarEnabled ? "Ukljucen" : "Iskljucen");

    if (radarEnabled) {
      drawCloudRadar();
    } else {
      stopRadarTimer();
      drawCloudRadar();
    }
  }

  function setRadarDate(date) {
    stopRadarTimer();
    const currentTime = selectedRadarTime();
    selectNearestRadarTime(`${date}T${currentTime}`);
    syncRadarControls();
    notifyFrameChange();
    drawCloudRadar();
    drawCounties();
    drawCities();
  }

  function setRadarTimeFromSelects() {
    stopRadarTimer();
    selectNearestRadarTime(`${selectedRadarDate}T${selectedRadarTime()}`);
    syncRadarControls();
    notifyFrameChange();
    drawCloudRadar();
    drawCounties();
    drawCities();
  }

  function selectNearestRadarTime(value) {
    const times = weatherData.cities[0].hourly.time;
    const target = new Date(value).getTime();
    const closestIndex = d3.leastIndex(times, (time) => Math.abs(new Date(time).getTime() - target));
    selectedRadarDate = dateKey(times[closestIndex]);
    selectRadarDateFrames(selectedRadarDate, closestIndex);
  }

  function syncRadarControls() {
    const time = weatherData.cities[0].hourly.time[currentRadarIndex()];
    d3.select("#radarDateSelect").property("value", dateKey(time));
    const [hour, minute] = formatRadarTimeInput(time).split(":");
    d3.select("#radarHourSelect").property("value", hour);
    d3.select("#radarMinuteSelect").property("value", minute);
  }

  function selectedRadarTime() {
    const hour = d3.select("#radarHourSelect").property("value") || "00";
    const minute = d3.select("#radarMinuteSelect").property("value") || "00";
    return `${hour}:${minute}`;
  }

  function toggleRadarPlayback() {
    if (radarPlaying) {
      stopRadarTimer();
      return;
    }

    if (!radarEnabled) {
      radarEnabled = true;
      d3.select("#radarToggle")
        .attr("aria-pressed", "true")
        .text("Ukljucen");
      drawCloudRadar();
    }

    startRadarTimer();
  }

  function startRadarTimer() {
    if (!radarFrameIndices.length) return;
    stopRadarTimer();
    radarPlaying = true;
    setRadarPlaybackButton();
    radarTimer = window.setInterval(() => {
      radarFramePosition = (radarFramePosition + 1) % radarFrameIndices.length;
      syncRadarControls();
      notifyFrameChange();
      drawCloudRadar();
      drawCounties();
      drawCities();
    }, RADAR_INTERVAL_MS);
  }

  function notifyFrameChange() {
    if (handlersRef.onFrameChange) {
      handlersRef.onFrameChange(currentRadarIndex());
    }
  }

  function pauseRadarTimerForMove() {
    if (radarTimer) {
      window.clearInterval(radarTimer);
      radarTimer = null;
    }
    radarPlaying = false;
    setRadarPlaybackButton();
  }

  function stopRadarTimer() {
    if (radarTimer) {
      window.clearInterval(radarTimer);
      radarTimer = null;
    }
    radarPlaying = false;
    setRadarPlaybackButton();
  }

  function setRadarPlaybackButton() {
    d3.select("#radarPlayPause")
      .attr("aria-pressed", radarPlaying ? "true" : "false")
      .text(radarPlaying ? "Pauza" : "Start");
  }

  window.WeatherMap = {
    initMap,
    nextRadarFrame,
    previousRadarFrame,
    setRadarDate,
    setRadarTimeFromSelects,
    setMetric,
    setSelectedCity,
    toggleRadar,
    toggleRadarPlayback
  };
})();
