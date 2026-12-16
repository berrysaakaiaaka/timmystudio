// test.js
// Jalankan dengan: node test.js

const API_KEY = process.env.ATLANTIC_API_KEY; // JANGAN menulis kunci di source code. Jalankan: ATLANTIC_API_KEY=... node tes.js
if (!API_KEY) { console.error("ATLANTIC_API_KEY belum diisi."); process.exit(1); }
const BASE_URL = "https://atlantich2h.com";

async function createDeposit() {
  // Sengaja pakai "metode" (bukan "method") sesuai contoh Anda
  const payload = new URLSearchParams({
    api_key: API_KEY,
    reff_id: "testrevdep" + Date.now(),
    nominal: 1,
    type: "ewallet",
    metode: "qris",
  });

  try {
    const response = await fetch(`${BASE_URL}/deposit/create`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: payload.toString(),
    });

    const text = await response.text();
    console.log("Status HTTP:", response.status);
    console.log("Raw response:", text);

    try {
      const data = JSON.parse(text);
      console.log("\nParsed:", JSON.stringify(data, null, 2));

      if (data.status && data.data) {
        console.log("\n=== Detail Deposit ===");
        console.log("ID         :", data.data.id);
        console.log("Reff ID    :", data.data.reff_id);
        console.log("Nominal    :", data.data.nominal);
        console.log("Fee        :", data.data.fee);
        console.log("Get Balance:", data.data.get_balance);
        console.log("QR String  :", data.data.qr_string);
        console.log("QR Image   :", data.data.qr_image);
        console.log("Status     :", data.data.status);
        console.log("Expired At :", data.data.expired_at);
      }
    } catch (e) {
      console.log("Response bukan JSON valid");
    }
  } catch (error) {
    console.error("Error:", error.message);
  }
}

createDeposit();