(function () {
  function renderLineChart(city, selectedFrameIndex) {
    const svg = d3.select("#lineChart");
    const node = svg.node();
    const width = node.clientWidth || 360;
    const height = node.clientHeight || 240;
    const margin = { top: 16, right: 18, bottom: 34, left: 42 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const fullSeries = DataService.getCitySeries(city);
    const series = fullSeries.filter((_, index) => index % 4 === 0);
    const selectedRow = fullSeries[selectedFrameIndex] || fullSeries[0];

    svg.attr("viewBox", `0 0 ${width} ${height}`);
    svg.selectAll("*").remove();

    const x = d3.scaleTime()
      .domain(d3.extent(series, (row) => row.time))
      .range([0, innerWidth]);

    const y = d3.scaleLinear()
      .domain(d3.extent(series, (row) => row.temperature))
      .nice()
      .range([innerHeight, 0]);

    const group = svg.append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    group.append("g")
      .attr("class", "axis")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x).ticks(5).tickFormat(d3.timeFormat("%d.%m.")));

    group.append("g")
      .attr("class", "axis")
      .call(d3.axisLeft(y).ticks(5));

    group.append("path")
      .datum(series)
      .attr("fill", "none")
      .attr("stroke", "#d9480f")
      .attr("stroke-width", 3)
      .attr("d", d3.line()
        .x((row) => x(row.time))
        .y((row) => y(row.temperature))
        .curve(d3.curveMonotoneX));

    group.selectAll("circle")
      .data(series.filter((_, index) => index % 8 === 0))
      .join("circle")
      .attr("cx", (row) => x(row.time))
      .attr("cy", (row) => y(row.temperature))
      .attr("r", 4)
      .attr("fill", "#d9480f")
      .on("mousemove", (event, row) => {
        AppUtils.showTooltip(event, `
          <strong>${AppUtils.dateLabel(row.time)}</strong>
          Temperatura: ${AppUtils.formatNumber(row.temperature)} °C<br>
          Vlaga: ${AppUtils.formatNumber(row.humidity, 0)} %
        `);
      })
      .on("mouseleave", AppUtils.hideTooltip);

    if (selectedRow) {
      group.append("line")
        .attr("x1", x(selectedRow.time))
        .attr("x2", x(selectedRow.time))
        .attr("y1", 0)
        .attr("y2", innerHeight)
        .attr("stroke", "#111827")
        .attr("stroke-dasharray", "4 4")
        .attr("stroke-width", 1.4);

      group.append("circle")
        .attr("cx", x(selectedRow.time))
        .attr("cy", y(selectedRow.temperature))
        .attr("r", 6)
        .attr("fill", "#111827")
        .attr("stroke", "white")
        .attr("stroke-width", 2)
        .on("mousemove", (event) => {
          AppUtils.showTooltip(event, `
            <strong>${AppUtils.dateLabel(selectedRow.time)}</strong>
            Temperatura: ${AppUtils.formatNumber(selectedRow.temperature)} °C<br>
            Vlaga: ${AppUtils.formatNumber(selectedRow.humidity, 0)} %<br>
            Oborine: ${AppUtils.formatNumber(selectedRow.precipitation)} mm
          `);
        })
        .on("mouseleave", AppUtils.hideTooltip);
    }

    group.append("text")
      .attr("x", -innerHeight / 2)
      .attr("y", -30)
      .attr("transform", "rotate(-90)")
      .attr("fill", "#607079")
      .attr("text-anchor", "middle")
      .attr("font-size", 12)
      .text("°C");
  }

  window.LineChart = { renderLineChart };
})();
