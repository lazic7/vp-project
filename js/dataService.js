(function () {
  const minutelyVariables = [
    "temperature_2m",
    "relative_humidity_2m",
    "precipitation",
    "cloud_cover",
    "wind_speed_10m",
    "wind_direction_10m",
    "weather_code"
  ];

  const dailyVariables = [
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_sum",
    "precipitation_probability_max"
  ];

  async function loadWeatherData() {
    try {
      const url = buildOpenMeteoUrl();
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
      const payload = await response.json();
      const cityPayloads = Array.isArray(payload) ? payload : [payload];
      return normalizeWeather(cityPayloads, "live");
    } catch (error) {
      console.warn("Koristi se lokalni fallback vremenski skup.", error);
      return normalizeWeather(buildFallbackPayload(), "fallback");
    }
  }

  function buildOpenMeteoUrl() {
    const cities = AppConfig.cities;
    const params = new URLSearchParams({
      latitude: cities.map((city) => city.lat).join(","),
      longitude: cities.map((city) => city.lon).join(","),
      minutely_15: minutelyVariables.join(","),
      hourly: "precipitation_probability",
      daily: dailyVariables.join(","),
      timezone: "Europe/Zagreb",
      forecast_days: "7",
      past_days: "7",
      forecast_minutely_15: String(7 * 24 * 4),
      past_minutely_15: String(7 * 24 * 4)
    });
    return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  }

  function normalizeWeather(payloads, source) {
    const cities = AppConfig.cities.map((city, index) => {
      const payload = payloads[index] || payloads[0];
      const weatherSeries = normalizeWeatherSeries(payload);
      const latestIndex = findLatestIndex(weatherSeries);
      const current = {
        temperature: valueAt(weatherSeries.temperature, latestIndex),
        humidity: valueAt(weatherSeries.humidity, latestIndex),
        precipitation: valueAt(weatherSeries.precipitation, latestIndex),
        precipitationProbability: valueAt(weatherSeries.precipitationProbability, latestIndex),
        cloudCover: valueAt(weatherSeries.cloudCover, latestIndex),
        wind: valueAt(weatherSeries.wind, latestIndex),
        windDirection: valueAt(weatherSeries.windDirection, latestIndex),
        weatherCode: valueAt(weatherSeries.weatherCode, latestIndex)
      };

      return {
        ...city,
        current,
        hourly: weatherSeries,
        daily: payload.daily || {}
      };
    });

    return {
      source,
      generatedAt: new Date(),
      cities,
      counties: aggregateCounties(cities)
    };
  }

  function normalizeWeatherSeries(payload) {
    const minutely = payload.minutely_15 || payload.hourly || {};
    const hourly = payload.hourly || {};
    const precipitationProbability = interpolateHourlyToSeries(
      hourly.time || [],
      hourly.precipitation_probability || [],
      minutely.time || []
    );

    return {
      time: minutely.time || [],
      temperature: minutely.temperature_2m || [],
      humidity: minutely.relative_humidity_2m || [],
      precipitation: minutely.precipitation || [],
      precipitationProbability,
      cloudCover: minutely.cloud_cover || [],
      wind: minutely.wind_speed_10m || [],
      windDirection: minutely.wind_direction_10m || [],
      weatherCode: minutely.weather_code || []
    };
  }

  function interpolateHourlyToSeries(hourlyTimes, hourlyValues, targetTimes) {
    if (!hourlyTimes.length || !targetTimes.length) return targetTimes.map(() => null);

    let hourlyIndex = 0;
    return targetTimes.map((time) => {
      const target = new Date(time).getTime();
      while (
        hourlyIndex < hourlyTimes.length - 1 &&
        new Date(hourlyTimes[hourlyIndex + 1]).getTime() <= target
      ) {
        hourlyIndex += 1;
      }
      return hourlyValues[hourlyIndex] ?? null;
    });
  }

  function findLatestIndex(hourly) {
    const now = Date.now();
    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;
    hourly.time.forEach((value, index) => {
      const distance = Math.abs(new Date(value).getTime() - now);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });
    return closestIndex;
  }

  function valueAt(values, index) {
    const value = values[index];
    return value === undefined || value === null ? null : Number(value);
  }

  function aggregateCounties(cities) {
    const groups = d3.group(cities, (city) => city.countyId);
    return Array.from(groups, ([countyId, group]) => {
      const metrics = ["temperature", "humidity", "precipitation", "cloudCover", "wind"];
      const current = {};
      metrics.forEach((metric) => {
        current[metric] = d3.mean(group, (city) => city.current[metric]);
      });

      return {
        countyId,
        county: group[0].county,
        cities: group,
        current
      };
    });
  }

  function buildFallbackPayload() {
    const start = d3.timeMinute.every(15).floor(d3.timeDay.offset(new Date(), -7));
    const steps = d3.timeMinute.every(15).range(start, d3.timeDay.offset(new Date(), 8));

    return AppConfig.cities.map((city, cityIndex) => {
      const coastFactor = city.lon < 16 ? 2.7 : 0;
      const altitudeFactor = city.countyId === "LS" ? -3.2 : 0;

      const rows = steps.map((date, stepIndex) => {
        const hourIndex = stepIndex / 4;
        const dailyWave = Math.sin(((date.getHours() - 7) / 24) * Math.PI * 2);
        const slowWave = Math.sin((hourIndex / 42) + cityIndex * 0.7);
        const rainWave = Math.max(0, Math.sin((hourIndex / 15) + city.lon));
        const temperature = 16 + coastFactor + altitudeFactor + dailyWave * 5 + slowWave * 3;
        const precipitation = rainWave > 0.72 ? Number(((rainWave - 0.72) * 9).toFixed(1)) : 0;
        const cloudCover = Math.min(100, Math.max(4, 35 + rainWave * 55 + slowWave * 12));
        return {
          time: date.toISOString(),
          temperature,
          humidity: Math.min(98, Math.max(35, 62 + rainWave * 25 - dailyWave * 8)),
          precipitation,
          precipitationProbability: Math.min(100, precipitation * 14 + rainWave * 35),
          cloudCover,
          wind: Math.max(3, 12 + Math.abs(slowWave) * 18 + (city.lon < 15 ? 4 : 0)),
          windDirection: (210 + cityIndex * 17 + hourIndex * 3) % 360,
          weatherCode: precipitation > 5 ? 63 : precipitation > 0 ? 61 : cloudCover > 65 ? 3 : cloudCover > 35 ? 2 : 0
        };
      });

      return {
        minutely_15: {
          time: rows.map((row) => row.time),
          temperature_2m: rows.map((row) => Number(row.temperature.toFixed(1))),
          relative_humidity_2m: rows.map((row) => Number(row.humidity.toFixed(0))),
          precipitation: rows.map((row) => row.precipitation),
          cloud_cover: rows.map((row) => Number(row.cloudCover.toFixed(0))),
          wind_speed_10m: rows.map((row) => Number(row.wind.toFixed(1))),
          wind_direction_10m: rows.map((row) => Number(row.windDirection.toFixed(0))),
          weather_code: rows.map((row) => row.weatherCode)
        },
        hourly: {
          time: rows.filter((_, index) => index % 4 === 0).map((row) => row.time),
          precipitation_probability: rows.filter((_, index) => index % 4 === 0).map((row) => Number(row.precipitationProbability.toFixed(0)))
        },
        daily: {}
      };
    });
  }

  function getCity(data, cityId) {
    return data.cities.find((city) => city.id === cityId) || data.cities[0];
  }

  function getCitySeries(city) {
    return city.hourly.time.map((time, index) => ({
      time: new Date(time),
      temperature: city.hourly.temperature[index],
      humidity: city.hourly.humidity[index],
      precipitation: city.hourly.precipitation[index],
      precipitationProbability: city.hourly.precipitationProbability[index],
      cloudCover: city.hourly.cloudCover[index],
      wind: city.hourly.wind[index],
      windDirection: city.hourly.windDirection[index],
      weatherCode: city.hourly.weatherCode[index]
    }));
  }

  function getCitySnapshot(city, index) {
    return {
      temperature: valueAt(city.hourly.temperature, index),
      humidity: valueAt(city.hourly.humidity, index),
      precipitation: valueAt(city.hourly.precipitation, index),
      precipitationProbability: valueAt(city.hourly.precipitationProbability, index),
      cloudCover: valueAt(city.hourly.cloudCover, index),
      wind: valueAt(city.hourly.wind, index),
      windDirection: valueAt(city.hourly.windDirection, index),
      weatherCode: valueAt(city.hourly.weatherCode, index)
    };
  }

  function aggregateCountiesAtIndex(cities, index) {
    const groups = d3.group(cities, (city) => city.countyId);
    return Array.from(groups, ([countyId, group]) => {
      const metrics = ["temperature", "humidity", "precipitation", "cloudCover", "wind"];
      const current = {};
      metrics.forEach((metric) => {
        current[metric] = d3.mean(group, (city) => getCitySnapshot(city, index)[metric]);
      });

      return {
        countyId,
        county: group[0].county,
        cities: group,
        current
      };
    });
  }

  function getWeatherBreakdown(city, selectedIndex) {
    const selectedDate = selectedIndex === undefined ? null : String(city.hourly.time[selectedIndex]).slice(0, 10);
    const counts = new Map(AppConfig.weatherCategories.map((category) => [category.key, 0]));

    city.hourly.time.forEach((time, index) => {
      if (selectedDate && String(time).slice(0, 10) !== selectedDate) return;
      const snapshot = getCitySnapshot(city, index);
      const key = AppUtils.classifyWeatherCode(snapshot.weatherCode, snapshot.cloudCover, snapshot.precipitation);
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    return AppConfig.weatherCategories
      .map((category) => ({
        ...category,
        value: counts.get(category.key) || 0
      }))
      .filter((category) => category.value > 0);
  }

  window.DataService = {
    aggregateCountiesAtIndex,
    getCity,
    getCitySeries,
    getCitySnapshot,
    getWeatherBreakdown,
    loadWeatherData
  };
})();
