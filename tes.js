// test.js
// Jalankan dengan: node test.js

const API_KEY = "q15mXLslVeL8QoTzi76OmONvvZeaqHSFbpbmlGyTiCsIhwOdRDysw89VJqPNYeyJjvuPP7aRIZ1XOJMJGIng4RSypY5qL3ILNB9t";
const BASE_URL = "https://atlantich2h.com";

async function getMetode() {
  // Hanya api_key + type, tanpa method/metode
  const payload = new URLSearchParams({
    api_key: API_KEY,
    type: "ewallet",
  });

  try {
    const response = await fetch(`${BASE_URL}/deposit/metode`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: payload.toString(),
    });

    const text = await response.text();
    console.log("Status HTTP:", response.status);
    console.log("Raw:", text);
  } catch (e) {
    console.error("Error:", e.message);
  }
}

getMetode();