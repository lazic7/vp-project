(function () {
  const cities = [
    { id: "zagreb", name: "Zagreb", countyId: "GZ", county: "Grad Zagreb", lat: 45.815, lon: 15.982, labelOffset: [10, -10], labelAnchor: "start" },
    { id: "samobor", name: "Samobor", countyId: "ZG", county: "Zagrebacka", lat: 45.803, lon: 15.718, labelOffset: [-10, 16], labelAnchor: "end" },
    { id: "krapina", name: "Krapina", countyId: "KZ", county: "Krapinsko-Zagorska", lat: 46.161, lon: 15.878 },
    { id: "varazdin", name: "Varazdin", countyId: "VA", county: "Varazdinska", lat: 46.305, lon: 16.337 },
    { id: "cakovec", name: "Cakovec", countyId: "ME", county: "Medimurska", lat: 46.389, lon: 16.433 },
    { id: "koprivnica", name: "Koprivnica", countyId: "KK", county: "Koprivnicko-Krizevacka", lat: 46.163, lon: 16.827 },
    { id: "bjelovar", name: "Bjelovar", countyId: "BB", county: "Bjelovarsko-Bilogorska", lat: 45.898, lon: 16.842 },
    { id: "virovitica", name: "Virovitica", countyId: "VP", county: "Viroviticko-Podravska", lat: 45.831, lon: 17.384 },
    { id: "pozega", name: "Pozega", countyId: "PS", county: "Pozesko-Slavonska", lat: 45.331, lon: 17.674 },
    { id: "slavonski-brod", name: "Slavonski Brod", countyId: "SP", county: "Brodsko-Posavska", lat: 45.16, lon: 18.015 },
    { id: "osijek", name: "Osijek", countyId: "OB", county: "Osjecko-Baranjska", lat: 45.555, lon: 18.695 },
    { id: "vukovar", name: "Vukovar", countyId: "VS", county: "Vukovarsko-Srijemska", lat: 45.351, lon: 19.003 },
    { id: "sisak", name: "Sisak", countyId: "SM", county: "Sisacko-Moslavacka", lat: 45.487, lon: 16.375 },
    { id: "karlovac", name: "Karlovac", countyId: "KA", county: "Karlovacka", lat: 45.493, lon: 15.555 },
    { id: "gospic", name: "Gospic", countyId: "LS", county: "Licko-Senjska", lat: 44.547, lon: 15.375 },
    { id: "rijeka", name: "Rijeka", countyId: "PG", county: "Primorsko-Goranska", lat: 45.327, lon: 14.442 },
    { id: "pula", name: "Pula", countyId: "IS", county: "Istarska", lat: 44.866, lon: 13.849 },
    { id: "zadar", name: "Zadar", countyId: "ZD", county: "Zadarska", lat: 44.119, lon: 15.232 },
    { id: "sibenik", name: "Sibenik", countyId: "SB", county: "Sibensko-Kninska", lat: 43.735, lon: 15.895 },
    { id: "split", name: "Split", countyId: "SD", county: "Splitsko-Dalmatinska", lat: 43.508, lon: 16.44 },
    { id: "dubrovnik", name: "Dubrovnik", countyId: "DN", county: "Dubrovacko-Neretvanska", lat: 42.65, lon: 18.094 }
  ];

  const metrics = {
    temperature: {
      label: "Temperatura",
      unit: "°C",
      domain: [-8, 8, 24, 38],
      colors: ["#2c7bb6", "#abd9e9", "#fdae61", "#d7191c"]
    },
    precipitation: {
      label: "Oborine",
      unit: "mm",
      domain: [0, 2, 10, 30],
      colors: ["#eff6ff", "#7dd3fc", "#0284c7", "#1e1b4b"]
    },
    humidity: {
      label: "Vlaga",
      unit: "%",
      domain: [30, 55, 75, 100],
      colors: ["#fef3c7", "#86efac", "#22c55e", "#065f46"]
    },
    cloudCover: {
      label: "Naoblaka",
      unit: "%",
      domain: [0, 35, 70, 100],
      colors: ["#f8fafc", "#cbd5e1", "#64748b", "#1f2937"]
    },
    wind: {
      label: "Vjetar",
      unit: "km/h",
      domain: [0, 12, 28, 55],
      colors: ["#f7fee7", "#bef264", "#65a30d", "#365314"]
    }
  };

  const weatherCategories = [
    { key: "sun", label: "Vedro", color: "#f2c94c" },
    { key: "cloud", label: "Oblacno", color: "#94a3b8" },
    { key: "rain", label: "Kisa", color: "#2f80ed" },
    { key: "snow", label: "Snijeg", color: "#a5f3fc" },
    { key: "fog", label: "Magla", color: "#cbd5e1" },
    { key: "storm", label: "Nevrijeme", color: "#7c3aed" }
  ];

  window.AppConfig = {
    cities,
    metrics,
    weatherCategories,
    defaultCityId: "zagreb",
    defaultMetric: "temperature",
    mapCenter: [44.95, 16.4],
    mapZoom: 7
  };
})();
