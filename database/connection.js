// /database/connection.js
const mysql = require("mysql");

// Buat koneksi ke MySQL
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "",
  database: "skysense",
});

db.connect((err) => {
  if (err) {
    console.error("❌ MySQL error:", err);
  } else {
    console.log("🟢 MySQL connected");
  }
});

// Fungsi untuk memasukkan data ke dalam database
function insertData(windSpeed, temperature, windDegree, humidity, ldr) {
  const sql = `
    INSERT INTO data_sensor
      (wind_speed, temperature, wind_degree, humidity, ldr, timestamp)
    VALUES
      (?, ?, ?, ?, ?, NOW())
  `;

  db.query(
    sql,
    [windSpeed, temperature, windDegree, humidity, ldr],
    (err, result) => {
      if (err) {
        console.error("❌ Insert error:", err);
        return;
      }
      console.log("✅ Data inserted successfully: ID", result.insertId);
    }
  );
}

// Fungsi untuk mengambil data rata-rata, maksimum, dan minimum dalam 1 hari
function selectAvgData(res) {
  const sql = `
   SELECT
  DATE(timestamp) AS tanggal,
  AVG(wind_speed) AS avg_wind_speed,
  MAX(wind_speed) AS max_wind_speed,
  MIN(wind_speed) AS min_wind_speed,
  AVG(temperature) AS avg_temperature,
  MAX(temperature) AS max_temperature,
  MIN(temperature) AS min_temperature,
  AVG(humidity) AS avg_humidity,
  MAX(humidity) AS max_humidity,
  MIN(humidity) AS min_humidity,
  AVG(ldr) AS avg_ldr,
  MAX(ldr) AS max_ldr,
  MIN(ldr) AS min_ldr
FROM data_sensor
GROUP BY DATE(timestamp)
ORDER BY DATE(timestamp) DESC;

  `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("❌ Select error:", err);
      return res.status(500).json({ error: "Database error" });
    }

    res.status(200).json(results); // ⬅️ INI PENTING: Mengirimkan hasil query dalam bentuk JSON
  });
}

module.exports = {
  insertData,
  selectAvgData, // menambahkan fungsi selectAvgData ke export
};
