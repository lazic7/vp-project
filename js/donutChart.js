(function () {
  function renderDonutChart(city, selectedFrameIndex) {
    const svg = d3.select("#donutChart");
    const node = svg.node();
    const width = node.clientWidth || 360;
    const height = node.clientHeight || 240;
    const legendWidth = 130;
    const chartWidth = Math.max(180, width - legendWidth);
    const radius = Math.min(chartWidth, height) / 2 - 18;
    const data = DataService.getWeatherBreakdown(city, selectedFrameIndex);

    svg.attr("viewBox", `0 0 ${width} ${height}`);
    svg.selectAll("*").remove();

    const group = svg.append("g")
      .attr("transform", `translate(${chartWidth / 2},${height / 2})`);

    const pie = d3.pie()
      .value((row) => row.value)
      .sort(null);

    const arc = d3.arc()
      .innerRadius(radius * 0.58)
      .outerRadius(radius);

    group.selectAll("path")
      .data(pie(data))
      .join("path")
      .attr("d", arc)
      .attr("fill", (row) => row.data.color)
      .attr("stroke", "white")
      .attr("stroke-width", 2)
      .on("mousemove", (event, row) => {
        const total = d3.sum(data, (item) => item.value);
        const percent = (row.data.value / total) * 100;
        AppUtils.showTooltip(event, `
          <strong>${row.data.label}</strong>
          ${AppUtils.formatNumber(percent, 0)} % sati u promatranom razdoblju
        `);
      })
      .on("mouseleave", AppUtils.hideTooltip);

    group.append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "-0.1em")
      .attr("font-size", 22)
      .attr("font-weight", 800)
      .text(data.length);

    group.append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "1.35em")
      .attr("fill", "#607079")
      .attr("font-size", 11)
      .text("stanja");

    const legend = svg.append("g")
      .attr("transform", `translate(${chartWidth + 22},${Math.max(18, height / 2 - data.length * 13)})`);

    const rows = legend.selectAll("g")
      .data(data)
      .join("g")
      .attr("transform", (_, index) => `translate(0,${index * 25})`);

    rows.append("rect")
      .attr("width", 12)
      .attr("height", 12)
      .attr("rx", 2)
      .attr("fill", (row) => row.color);

    rows.append("text")
      .attr("x", 18)
      .attr("y", 10)
      .attr("fill", "#30464f")
      .attr("font-size", 12)
      .text((row) => row.label);
  }

  window.DonutChart = { renderDonutChart };
})();
