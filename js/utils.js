(function () {
  const tooltip = () => d3.select("#tooltip");

  function formatNumber(value, digits = 1) {
    if (value === null || value === undefined || Number.isNaN(value)) return "-";
    return Number(value).toFixed(digits);
  }

  function metricValue(city, metric) {
    if (!city || !city.current) return null;
    return city.current[metric];
  }

  function metricColorScale(metricKey) {
    const metric = AppConfig.metrics[metricKey];
    return d3.scaleLinear()
      .domain(metric.domain)
      .range(metric.colors)
      .clamp(true)
      .interpolate(d3.interpolateRgb);
  }

  function showTooltip(event, html) {
    tooltip()
      .html(html)
      .style("left", `${event.clientX + 14}px`)
      .style("top", `${event.clientY + 14}px`)
      .attr("hidden", null);
  }

  function moveTooltip(event) {
    tooltip()
      .style("left", `${event.clientX + 14}px`)
      .style("top", `${event.clientY + 14}px`);
  }

  function hideTooltip() {
    tooltip().attr("hidden", true);
  }

  function classifyWeatherCode(code, cloudCover, precipitation) {
    if ([95, 96, 99].includes(code)) return "storm";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code) || precipitation > 0.2) return "rain";
    if ([45, 48].includes(code)) return "fog";
    if (cloudCover >= 45 || [1, 2, 3].includes(code)) return "cloud";
    return "sun";
  }

  function dateLabel(isoString) {
    return new Intl.DateTimeFormat("hr-HR", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit"
    }).format(new Date(isoString));
  }

  function radarTimeLabel(unixSeconds) {
    return new Intl.DateTimeFormat("hr-HR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(unixSeconds * 1000));
  }

  function buildLegend(metricKey) {
    const metric = AppConfig.metrics[metricKey];
    const gradient = metric.colors
      .map((color, index) => {
        const offset = (index / (metric.colors.length - 1)) * 100;
        return `${color} ${offset}%`;
      })
      .join(", ");

    d3.select("#mapLegend").html(`
      <strong>${metric.label}</strong>
      <div class="legend-bar" style="background: linear-gradient(90deg, ${gradient})"></div>
      <div class="legend-labels">
        <span>${metric.domain[0]} ${metric.unit}</span>
        <span>${metric.domain[metric.domain.length - 1]} ${metric.unit}</span>
      </div>
    `);
  }

  window.AppUtils = {
    buildLegend,
    classifyWeatherCode,
    dateLabel,
    formatNumber,
    hideTooltip,
    metricColorScale,
    metricValue,
    moveTooltip,
    radarTimeLabel,
    showTooltip
  };
})();
