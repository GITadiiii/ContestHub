async function fetchCF() {
  try {
    const res = await fetch('https://codeforces.com/api/contest.list');
    const data = await res.json();
    if (data.status === 'OK') {
      const upcoming = data.result.filter(c => c.phase === 'BEFORE');
      console.log('Upcoming CF Contests from live API:', upcoming.map(c => ({
        name: c.name,
        startTime: new Date(c.startTimeSeconds * 1000).toISOString(),
        startTimeLocal: new Date(c.startTimeSeconds * 1000).toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })
      })));
    } else {
      console.log('API status not OK:', data);
    }
  } catch (err) {
    console.error('Fetch error:', err.message);
  }
}
fetchCF();
