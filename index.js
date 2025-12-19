// index.js
const express = require("express");
const axios = require("axios");
const WebSocket = require("ws");
const cors = require("cors");
const mqtt = require("mqtt");

// Impor fungsi insertData dan selectAvgData dari file connection.js
const { insertData, selectAvgData } = require("./database/connection");

const app = express();
app.use(cors());
app.use(express.json()); // Middleware untuk meng-handle JSON request body

// ================== PORT ==================
const HTTP_PORT = 3000;
const WS_PORT = 3001;

// ================== ECOWITT CONFIG ==================
const ECOWITT_URL = "https://api.ecowitt.net/api/v3/device/real_time";
const PARAMS = {
  application_key: "7C626EEA90AD5E75C04CBB7E4EC293E8",
  api_key: "e81dc69b-f7fd-41fa-95dd-b884298726b8",
  mac: "48:E7:29:5F:05:68",
  call_back: "all",
};

// ================== MQTT (HIVEMQ PUBLIC) ==================
const MQTT_BROKER = "mqtt://broker.hivemq.com:1883";
const MQTT_TOPIC = "ecowitt/weather";

const mqttClient = mqtt.connect(MQTT_BROKER, {
  reconnectPeriod: 3000,
});

mqttClient.on("connect", () => {
  console.log("🟢 MQTT HiveMQ connected");
});

mqttClient.on("error", (err) => {
  console.error("🔴 MQTT error:", err.message);
});

// ================== WEBSOCKET ==================
const wss = new WebSocket.Server({ port: WS_PORT });

wss.on("connection", (ws) => {
  console.log("📡 WebSocket client connected");

  ws.on("close", () => {
    console.log("❌ WebSocket client disconnected");
  });
});

// ================== API Insert Data ==================
// Endpoint untuk memasukkan data ke dalam database
app.post("/insert", (req, res) => {
  const { windSpeed, temperature, windDegree, humidity, ldr } = req.body;

  if (!windSpeed || !temperature || !windDegree || !humidity || !ldr) {
    return res.status(400).json({ error: "All fields are required!" });
  }

  insertData(windSpeed, temperature, windDegree, humidity, ldr);
  res.status(200).json({ message: "Data inserted successfully!" });
});

// ================== API Select Average Data (1 Day) ==================
// Endpoint untuk mengambil rata-rata data dalam 1 hari
app.get("/avgdata", (req, res) => {
  selectAvgData(res); // Mengambil data rata-rata dalam 1 hari
});

// ================== GLOBAL PAYLOAD ==================
let lastPayload = null;

// ================== FETCH ECOWITT (REALTIME) ==================
async function fetchEcowitt() {
  try {
    const res = await axios.get(ECOWITT_URL, { params: PARAMS });
    const data = res.data?.data;
    if (!data) return;

    const payload = {
      temperature:
        data.outdoor?.temperature?.value != null
          ? ((parseFloat(data.outdoor.temperature.value) - 32) * 5) / 9
          : null,

      humidity:
        data.outdoor?.humidity?.value != null
          ? parseFloat(data.outdoor.humidity.value)
          : null,

      windSpeed:
        data.wind?.wind_speed?.value != null
          ? parseFloat(data.wind.wind_speed.value)
          : null,

      windDirection:
        data.wind?.wind_direction?.value != null
          ? parseFloat(data.wind.wind_direction.value)
          : null,

      rainRate:
        data.rainfall?.rain_rate?.value != null
          ? parseFloat(data.rainfall.rain_rate.value) * 25.4
          : 0,

      light:
        data?.solar_and_uvi?.solar?.value != null
          ? parseFloat(data.solar_and_uvi.solar.value)
          : 0,

      timestamp: Date.now(),
    };

    // simpan payload terakhir
    lastPayload = payload;

    // ===== WebSocket =====
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(payload));
      }
    });

    // ===== MQTT =====
    mqttClient.publish(MQTT_TOPIC, JSON.stringify(payload));

    console.log("📡 Realtime sent:", payload);
  } catch (err) {
    console.error("❌ Ecowitt error:", err.message);
  }
}

// ================== INSERT DB (1 JAM SEKALI) ==================
setInterval(() => {
  if (!lastPayload) return;

  insertData(
    lastPayload.windSpeed,
    lastPayload.temperature,
    lastPayload.windDirection,
    lastPayload.rainRate > 0 ? 1 : 0, // is_raining
    lastPayload.humidity,
    lastPayload.light
  );

  console.log("💾 Data inserted to DB (1 hour interval)");
}, 60 * 60 * 1000); // 1 JAM

// ================== POLLING REALTIME ==================
setInterval(fetchEcowitt, 5000); // 10 detik

// ================== HTTP ==================
app.get("/", (req, res) => {
  res.send("🚀 Ecowitt Realtime Server Running");
});

// Start the server
app.listen(HTTP_PORT, () => {
  console.log(`🌐 HTTP : http://localhost:${HTTP_PORT}`);
  console.log(`📡 WS   : ws://localhost:${WS_PORT}`);
  console.log(`📨 MQTT: ${MQTT_TOPIC}`);
});
