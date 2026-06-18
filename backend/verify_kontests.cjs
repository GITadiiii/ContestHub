async function fetchKontests() {
  try {
    const res = await fetch('https://kontests.net/api/v1/all');
    if (res.ok) {
      const data = await res.json();
      console.log('Total fetched from Kontests API:', data.length);
      console.log('Sample contests:', data.slice(0, 5).map(c => ({
        site: c.site,
        name: c.name,
        start_time: c.start_time
      })));
    } else {
      console.log('Kontests API status:', res.status);
    }
  } catch (err) {
    console.error('Fetch error:', err.message);
  }
}
fetchKontests();
