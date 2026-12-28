// On Vercel, wake the free Render API before building, since the build fetches data
// and a sleeping free service takes up to a minute to start. Does nothing locally.
const url = process.env.API_URL;
if (!process.env.VERCEL || !url) process.exit(0);
const until = Date.now() + 180_000;
while (Date.now() < until) {
  try {
    const r = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(30_000) });
    const j = await r.json();
    if (r.ok && j.ok) { console.log(`API is up (data ${j.data_version})`); process.exit(0); }
  } catch {}
  console.log("Waiting for the API to wake up...");
  await new Promise((r) => setTimeout(r, 5000));
}
console.error(`API at ${url} did not respond in 3 minutes. Check API_URL and the Render service.`);
process.exit(1);
