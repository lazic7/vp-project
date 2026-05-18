(async function () {
  let weatherData;
  let selectedCityId = AppConfig.defaultCityId;
  let selectedMetric = AppConfig.defaultMetric;
  let selectedFrameIndex = 0;

  window.AppController = {
    selectCity,
    setFrameIndex
  };

  initSelectors();
  bindControls();

  weatherData = await DataService.loadWeatherData();
  updateStatus(weatherData.source);
  await WeatherMap.initMap(weatherData, {
    onCitySelect: selectCity,
    onFrameChange: setFrameIndex
  });
  renderAll();

  function initSelectors() {
    const citySelect = d3.select("#citySelect");
    citySelect.selectAll("option")
      .data(AppConfig.cities)
      .join("option")
      .attr("value", (city) => city.id)
      .text((city) => city.name);

    d3.select("#citySelect").property("value", selectedCityId);
    d3.select("#metricSelect").property("value", selectedMetric);
  }

  function bindControls() {
    d3.select("#metricSelect").on("change", function () {
      selectedMetric = this.value;
      WeatherMap.setMetric(selectedMetric);
    });

    d3.select("#citySelect").on("change", function () {
      selectCity(this.value);
    });

    d3.select("#radarToggle").on("click", WeatherMap.toggleRadar);
    d3.select("#radarPrev").on("click", WeatherMap.previousRadarFrame);
    d3.select("#radarNext").on("click", WeatherMap.nextRadarFrame);
    d3.select("#radarPlayPause").on("click", WeatherMap.toggleRadarPlayback);
    d3.select("#radarDateSelect").on("change", function () {
      WeatherMap.setRadarDate(this.value);
    });
    d3.select("#radarHourSelect").on("change", WeatherMap.setRadarTimeFromSelects);
    d3.select("#radarMinuteSelect").on("change", WeatherMap.setRadarTimeFromSelects);

    window.addEventListener("resize", () => {
      renderAll();
    });
  }

  function selectCity(cityId) {
    selectedCityId = cityId;
    d3.select("#citySelect").property("value", cityId);
    WeatherMap.setSelectedCity(cityId);
    renderCityDetails();
  }

  function renderAll() {
    if (!weatherData) return;
    renderCityDetails();
  }

  function renderCityDetails() {
    const city = DataService.getCity(weatherData, selectedCityId);
    if (!city) return;
    const snapshot = DataService.getCitySnapshot(city, selectedFrameIndex);

    d3.select("#selectedCityName").text(city.name);
    d3.select("#factTemperature").text(`${AppUtils.formatNumber(snapshot.temperature)} °C`);
    d3.select("#factCounty").text(city.county);
    d3.select("#factHumidity").text(`${AppUtils.formatNumber(snapshot.humidity, 0)} %`);
    d3.select("#factPrecipitation").text(`${AppUtils.formatNumber(snapshot.precipitation)} mm`);
    d3.select("#factCloudCover").text(`${AppUtils.formatNumber(snapshot.cloudCover, 0)} %`);
    d3.select("#factWind").text(`${AppUtils.formatNumber(snapshot.wind)} km/h`);

    LineChart.renderLineChart(city, selectedFrameIndex);
    DonutChart.renderDonutChart(city, selectedFrameIndex);
  }

  function setFrameIndex(frameIndex) {
    selectedFrameIndex = frameIndex;
    renderCityDetails();
  }

  function updateStatus(source) {
    const message = source === "live"
      ? "Prikazani su aktualni API podaci"
      : "API nije dostupan, prikazan je lokalni demo skup";
    d3.select("#dataStatus").text(message);
  }
})();
