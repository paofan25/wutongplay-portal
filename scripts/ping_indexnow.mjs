const urls = [
  "https://wutongplay.top/",
  "https://wutongplay.top/footprints",
  "https://wutongplay.top/forum",
  "https://wutongplay.top/vrc",
  "https://wutongplay.top/arcade",
  "https://wutongplay.top/games",
  "https://wutongplay.top/support",
];

async function main() {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: "wutongplay.top",
      key: "wutongplay2026indexnowkey",
      keyLocation: "https://wutongplay.top/wutongplay2026indexnowkey.txt",
      urlList: urls,
    }),
  });
  console.log("IndexNow status:", res.status, await res.text());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
