
const WEATHER_CODES = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snowfall",
  73: "Moderate snowfall",
  75: "Heavy snowfall",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail"
};

async function fetchJSON(url, options = {}) {
  let response;

  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(15000)
    });
  } catch (error) {
    if (error.name === "TimeoutError") {
      throw new Error("The external service took too long to respond.");
    }

    throw new Error("Unable to connect to the external service.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const reason =
      data?.detail ||
      data?.message ||
      data?.error ||
      `HTTP ${response.status}`;

    throw new Error(`External service error: ${reason}`);
  }

  if (!data || typeof data !== "object") {
    throw new Error("The external service returned an invalid response.");
  }

  return data;
}

function validateString(value, field, maxLength = 200) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new Error(
      `${field} must be a non-empty string of at most ${maxLength} characters.`
    );
  }

  return value.trim();
}

async function getWeather(args) {
  const location = validateString(args.location, "Location", 100);

  const temperatureUnit = args.temperatureUnit || "celsius";

  if (!["celsius", "fahrenheit"].includes(temperatureUnit)) {
    throw new Error("Temperature unit must be celsius or fahrenheit.");
  }

  // Resolve the requested city into coordinates.
  const geocodingURL = new URL(
    "https://geocoding-api.open-meteo.com/v1/search"
  );

  geocodingURL.searchParams.set("name", location);
  geocodingURL.searchParams.set("count", "5");
  geocodingURL.searchParams.set("language", "en");
  geocodingURL.searchParams.set("format", "json");

  const geocodingData = await fetchJSON(geocodingURL);

  if (!geocodingData.results?.length) {
    return {
      success: false,
      error: `I couldn't find a location matching "${location}". Please provide a more specific city or region.`
    };
  }

  // Use the first matching location returned by Open-Meteo.
  const place = geocodingData.results[0];

  const forecastURL = new URL(
    "https://api.open-meteo.com/v1/forecast"
  );

  forecastURL.searchParams.set("latitude", String(place.latitude));
  forecastURL.searchParams.set("longitude", String(place.longitude));

  forecastURL.searchParams.set(
    "current",
    [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "precipitation",
      "weather_code",
      "wind_speed_10m"
    ].join(",")
  );

  forecastURL.searchParams.set(
    "daily",
    [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_sum",
      "precipitation_probability_max"
    ].join(",")
  );

  forecastURL.searchParams.set("forecast_days", "3");
  forecastURL.searchParams.set("timezone", "auto");
  forecastURL.searchParams.set("temperature_unit", temperatureUnit);

  const forecastData = await fetchJSON(forecastURL);

  if (!forecastData.current || !forecastData.daily) {
    throw new Error("Weather data was incomplete.");
  }

  const current = forecastData.current;
  const daily = forecastData.daily;

  const forecast = daily.time.map((date, index) => ({
    date,
    condition:
      WEATHER_CODES[daily.weather_code[index]] || "Unknown conditions",
    maximumTemperature: daily.temperature_2m_max[index],
    minimumTemperature: daily.temperature_2m_min[index],
    precipitation: daily.precipitation_sum[index],
    precipitationProbability:
      daily.precipitation_probability_max[index]
  }));

  return {
    success: true,
    source: "Open-Meteo",
    location: {
      name: place.name,
      region: place.admin1 || null,
      country: place.country || null,
      timezone: forecastData.timezone
    },
    current: {
      time: current.time,
      condition:
        WEATHER_CODES[current.weather_code] || "Unknown conditions",
      temperature: current.temperature_2m,
      feelsLike: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      precipitation: current.precipitation,
      windSpeed: current.wind_speed_10m,
      units: forecastData.current_units
    },
    forecast,
    message: "Weather data retrieved successfully."
  };
}

async function searchWeb(args) {
  const query = validateString(args.query, "Search query", 300);

  const maxResults = args.maxResults === undefined ? 5 : args.maxResults;

  if (
    !Number.isInteger(maxResults) ||
    maxResults < 1 ||
    maxResults > 10
  ) {
    throw new Error("maxResults must be an integer between 1 and 10.");
  }

  const apiKey = process.env.TAVILY_API_KEY;

  if (!apiKey) {
    return {
      success: false,
      error:
        "Web Search is not configured yet. Add TAVILY_API_KEY to backend/.env and restart the backend."
    };
  }

  const data = await fetchJSON("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "basic",
      topic: "general",
      max_results: maxResults,
      include_answer: true,
      include_raw_content: false
    })
  });

  return {
    success: true,
    source: "Tavily",
    query,
    answer: data.answer || null,
    results: (data.results || []).slice(0, maxResults).map((item) => ({
      title: item.title || "Untitled result",
      url: item.url,
      content: (item.content || "").slice(0, 1200),
      score: item.score,
      publishedDate: item.published_date || null
    })),
    message: "Web search completed successfully."
  };
}

export async function executeExternalTool(toolName, args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    throw new Error("Invalid external tool arguments.");
  }

  switch (toolName) {
    case "get_weather":
      return getWeather(args);

    case "search_web":
      return searchWeb(args);

    default:
      throw new Error(`External tool "${toolName}" is not available.`);
  }
}
