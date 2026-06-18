// ContestHub Chrome Extension New Tab JavaScript

const DEFAULT_MOCK_CONTEST = {
  name: "Codeforces Round #1100 (Div. 2)",
  platform: "Codeforces",
  division: "Div. 2",
  start_time: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // starts in 2 hours
  registration_url: "https://codeforces.com/contests"
};

async function loadNextContest() {
  const contestNameEl = document.getElementById('contest-name');
  const platformEl = document.getElementById('contest-platform');
  const divisionEl = document.getElementById('contest-division');
  const countdownEl = document.getElementById('countdown-timer');
  const viewBtn = document.getElementById('btn-view');
  const reminderBtn = document.getElementById('btn-reminder');

  let contest = null;
  let apiSucceeded = false;

  try {
    // Attempt to fetch from ContestHub Local API
    const response = await fetch('http://localhost:5000/api/contests');
    if (response.ok) {
      const contests = await response.json();
      const now = Date.now();
      const upcoming = contests.filter(c => {
        const startTime = new Date(c.start_time).getTime();
        const endTime = startTime + (c.duration_minutes || 120) * 60 * 1000;
        return startTime > now && endTime >= now;
      });
      if (upcoming.length > 0) {
        contest = upcoming[0];
      }
      apiSucceeded = true;
    }
  } catch (err) {
    console.warn("Failed to fetch from local ContestHub server.", err.message);
  }

  // If API succeeded and returned no contests, show the empty state
  if (!contest && apiSucceeded) {
    contestNameEl.innerText = "No Upcoming Contest Scheduled";
    platformEl.style.display = 'none';
    divisionEl.style.display = 'none';
    countdownEl.innerText = "--:--:--";
    viewBtn.style.display = 'none';
    reminderBtn.style.display = 'none';
    document.querySelector('.countdown-label').innerText = "CALENDAR EMPTY";
    return;
  } else if (!contest && !apiSucceeded) {
    // Server is down. Use the mock contest as fallback
    contest = DEFAULT_MOCK_CONTEST;
  }

  // Ensure elements are visible
  platformEl.style.display = 'inline-block';
  divisionEl.style.display = 'inline-block';
  viewBtn.style.display = 'inline-flex';
  reminderBtn.style.display = 'inline-flex';
  document.querySelector('.countdown-label').innerText = "COUNTDOWN TO START";

  // Update UI Elements
  contestNameEl.innerText = contest.name;
  platformEl.innerText = `Platform: ${contest.platform}`;
  divisionEl.innerText = `Division: ${contest.division || 'Open'}`;
  viewBtn.href = contest.registration_url || 'http://localhost:3000';

  // Tick Countdown
  function updateTimer() {
    const startMs = new Date(contest.start_time).getTime();
    const diff = startMs - Date.now();

    if (diff <= 0) {
      countdownEl.innerText = "Started";
      clearInterval(timerInterval);
      return;
    }

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    const pad = (num) => String(num).padStart(2, '0');
    countdownEl.innerText = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }

  updateTimer();
  const timerInterval = setInterval(updateTimer, 1000);

  // Set Reminder Event
  reminderBtn.onclick = () => {
    if (reminderBtn.classList.contains('btn-success')) return;

    // Simulate scheduling notification via Chrome Alarms
    if (typeof chrome !== 'undefined' && chrome.alarms) {
      const alarmTime = new Date(contest.start_time).getTime() - 60 * 60 * 1000; // 1 hour before
      chrome.alarms.create(`reminder-${contest.name}`, { when: Math.max(Date.now(), alarmTime) });
    }

    reminderBtn.innerText = "✓ Reminder Active";
    reminderBtn.className = "btn btn-success";
  };
}

document.addEventListener('DOMContentLoaded', loadNextContest);
