// ========================
// Pomodoro Timer - Renderer (Ghibli Edition)
// ========================

const MODES = {
  focus: { label: '专注中... 像龙猫一样专注吧', color: '#e8d5b5', notifyTitle: '专注完成！', notifyBody: '休息一下吧，你做得很好！像小梅一样开心地去玩吧~' },
  shortBreak: { minutes: 5, label: '短休息... 享受森林的宁静', color: '#7cb342', notifyTitle: '休息结束！', notifyBody: '准备好开始下一轮专注了吗？' },
  longBreak: { minutes: 15, label: '长休息... 让心灵在雨中沉淀', color: '#81d4fa', notifyTitle: '长休息结束！', notifyBody: '充电完成，继续加油！' }
};

const FOCUS_OPTIONS = [25, 45, 50];

let currentMode = 'focus';
let focusDuration = parseInt(localStorage.getItem('pomodoro_focusDuration')) || 25;
let totalSeconds = focusDuration * 60;
let remainingSeconds = totalSeconds;
let isRunning = false;
let timerInterval = null;
let timerEndTime = 0;
let completedPomodoros = 0;
let totalFocusMinutes = 0;
let isPinned = false;

// Today's date key for localStorage
const todayKey = getTodayKey();

// Audio context for beep
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

function playBeep() {
  try {
    const ctx = getAudioContext();
    // Gentle chime sound - Ghibli style
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5 - major chord
    notes.forEach((freq, i) => {
      setTimeout(() => {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        oscillator.frequency.value = freq;
        oscillator.type = 'sine';
        gainNode.gain.setValueAtTime(0.2, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 1.2);
      }, i * 300);
    });
  } catch (e) {
    console.log('Audio play failed:', e);
  }
}

// ========================
// Date & localStorage
// ========================

function getTodayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getWeekdayName(date) {
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return weekdays[date.getDay()];
}

function initDateDisplay() {
  const now = new Date();
  const dateStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${getWeekdayName(now)}`;
  document.getElementById('dateDisplay').textContent = dateStr;
}

function loadTodayStats() {
  try {
    const data = localStorage.getItem('pomodoro_' + todayKey);
    if (data) {
      const stats = JSON.parse(data);
      completedPomodoros = stats.count || 0;
      totalFocusMinutes = stats.minutes || 0;
    }
  } catch (e) {
    console.log('Failed to load stats:', e);
  }
  updateStatsDisplay();
}

function saveTodayStats() {
  try {
    const stats = {
      count: completedPomodoros,
      minutes: totalFocusMinutes,
      date: todayKey
    };
    localStorage.setItem('pomodoro_' + todayKey, JSON.stringify(stats));
  } catch (e) {
    console.log('Failed to save stats:', e);
  }
}

function updateStatsDisplay() {
  document.getElementById('completedCount').textContent = completedPomodoros;
  document.getElementById('totalFocusTime').textContent = totalFocusMinutes;
  document.getElementById('todayStats').textContent = `今日已完成 ${completedPomodoros} 个番茄钟`;
}

// ========================
// Rain Decoration
// ========================

function initRainDecoration() {
  const container = document.getElementById('rainDecoration');
  if (!container) return;
  for (let i = 0; i < 15; i++) {
    const drop = document.createElement('div');
    drop.className = 'rain-drop';
    drop.style.left = Math.random() * 100 + '%';
    drop.style.animationDuration = (1.5 + Math.random() * 2) + 's';
    drop.style.animationDelay = Math.random() * 2 + 's';
    drop.style.height = (15 + Math.random() * 20) + 'px';
    container.appendChild(drop);
  }
}

// ========================
// DOM Elements
// ========================

const minutesEl = document.getElementById('minutes');
const secondsEl = document.getElementById('seconds');
const timerLabelEl = document.getElementById('timerLabel');
const toggleBtn = document.getElementById('toggleBtn');
const toggleText = document.getElementById('toggleText');
const playIcon = document.getElementById('playIcon');
const pauseIcon = document.getElementById('pauseIcon');
const resetBtn = document.getElementById('resetBtn');
const pinBtn = document.getElementById('pinBtn');
const progressFill = document.querySelector('.progress-ring-fill');
const modeTabs = document.querySelectorAll('.mode-tab');
const completedCountEl = document.getElementById('completedCount');
const totalFocusTimeEl = document.getElementById('totalFocusTime');

const CIRCUMFERENCE = 2 * Math.PI * 120; // r=120

// ========================
// Timer Logic
// ========================

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return { m: String(m).padStart(2, '0'), s: String(s).padStart(2, '0') };
}

function updateDisplay() {
  const { m, s } = formatTime(remainingSeconds);
  minutesEl.textContent = m;
  secondsEl.textContent = s;

  // Update progress ring
  const progress = remainingSeconds / totalSeconds;
  const offset = CIRCUMFERENCE * (1 - progress);
  progressFill.style.strokeDashoffset = offset;

  // Update tray tooltip if available
  if (window.electronAPI) {
    const modeName = currentMode === 'focus' ? '专注' : currentMode === 'shortBreak' ? '短休息' : '长休息';
    window.electronAPI.updateTrayTooltip(`森之番茄钟 - ${modeName}: ${m}:${s}`);
  }

  // Update window title
  document.title = `${m}:${s} - 森之番茄钟`;
}

function switchMode(mode) {
  if (isRunning) {
    pauseTimer();
  }
  currentMode = mode;
  if (mode === 'focus') {
    totalSeconds = focusDuration * 60;
  } else {
    totalSeconds = MODES[mode].minutes * 60;
  }
  remainingSeconds = totalSeconds;

  // Show/hide focus duration selector
  const selector = document.getElementById('focusDurationSelector');
  if (selector) {
    selector.style.display = mode === 'focus' ? 'flex' : 'none';
  }

  // Update UI
  modeTabs.forEach(tab => {
    tab.classList.toggle('active', tab.dataset.mode === mode);
  });

  // Update color
  const config = MODES[mode];
  progressFill.style.stroke = config.color;
  timerLabelEl.textContent = mode === 'focus' ? '准备开始专注' : mode === 'shortBreak' ? '准备开始短休息' : '准备开始长休息';

  // Update body class for CSS theming
  document.body.className = `mode-${mode}`;

  updateDisplay();
}

function startTimer() {
  if (isRunning) return;
  isRunning = true;

  const config = MODES[currentMode];
  timerLabelEl.textContent = config.label;
  toggleText.textContent = '暂停';
  playIcon.style.display = 'none';
  pauseIcon.style.display = 'block';

  // Use absolute time so the timer is accurate even after minimize/sleep
  timerEndTime = Date.now() + remainingSeconds * 1000;

  timerInterval = setInterval(() => {
    remainingSeconds = Math.max(0, Math.round((timerEndTime - Date.now()) / 1000));
    updateDisplay();

    if (remainingSeconds <= 0) {
      completeTimer();
    }
  }, 500);
}

function pauseTimer() {
  if (!isRunning) return;
  isRunning = false;
  clearInterval(timerInterval);
  timerInterval = null;

  timerLabelEl.textContent = '已暂停';
  toggleText.textContent = '继续';
  playIcon.style.display = 'block';
  pauseIcon.style.display = 'none';
}

function resetTimer() {
  pauseTimer();
  if (currentMode === 'focus') {
    totalSeconds = focusDuration * 60;
  }
  remainingSeconds = totalSeconds;
  const config = MODES[currentMode];
  timerLabelEl.textContent = currentMode === 'focus' ? '准备开始专注' : currentMode === 'shortBreak' ? '准备开始短休息' : '准备开始长休息';
  toggleText.textContent = '开始';
  playIcon.style.display = 'block';
  pauseIcon.style.display = 'none';
  updateDisplay();
}

function completeTimer() {
  pauseTimer();
  playBeep();

  const config = MODES[currentMode];
  timerLabelEl.textContent = '已完成！森林为你鼓掌~';

  // Pulse animation
  document.querySelector('.progress-ring').classList.add('pulse-animation');
  setTimeout(() => {
    document.querySelector('.progress-ring').classList.remove('pulse-animation');
  }, 1800);

  // Show desktop alert popup
  if (window.electronAPI && window.electronAPI.showAlert) {
    window.electronAPI.showAlert(config.notifyTitle, config.notifyBody);
  }

  // Also show system notification
  if (window.electronAPI && window.electronAPI.showNotification) {
    window.electronAPI.showNotification(config.notifyTitle, config.notifyBody);
  }

  // Update stats for focus sessions
  if (currentMode === 'focus') {
    completedPomodoros++;
    totalFocusMinutes += focusDuration;
    updateStatsDisplay();
    saveTodayStats();
  }

  // Auto-switch suggestion
  setTimeout(() => {
    if (currentMode === 'focus') {
      if (completedPomodoros % 4 === 0) {
        switchMode('longBreak');
      } else {
        switchMode('shortBreak');
      }
    } else {
      switchMode('focus');
    }
  }, 2500);
}

function toggleTimer() {
  if (isRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function togglePin() {
  isPinned = !isPinned;
  pinBtn.classList.toggle('active', isPinned);

  if (window.electronAPI && window.electronAPI.setAlwaysOnTop) {
    window.electronAPI.setAlwaysOnTop(isPinned);
  }
}

// ========================
// Event Listeners
// ========================

toggleBtn.addEventListener('click', toggleTimer);
resetBtn.addEventListener('click', resetTimer);
pinBtn.addEventListener('click', togglePin);

modeTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    switchMode(tab.dataset.mode);
  });
});

// Focus duration selectors
const durationOptions = document.querySelectorAll('.duration-option');
durationOptions.forEach(btn => {
  btn.addEventListener('click', () => {
    if (currentMode !== 'focus') return;
    const mins = parseInt(btn.dataset.minutes);
    if (mins === focusDuration) return;

    focusDuration = mins;
    durationOptions.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    // Persist
    localStorage.setItem('pomodoro_focusDuration', focusDuration);

    // Update timer if not running
    if (!isRunning) {
      totalSeconds = focusDuration * 60;
      remainingSeconds = totalSeconds;
      updateDisplay();
    }
  });
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    toggleTimer();
  } else if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) {
    resetTimer();
  }
});

// ========================
// Ghibli Decorations
// ========================

function initSootSprites() {
  const container = document.getElementById('spritesContainer');
  if (!container) return;
  const count = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < count; i++) {
    const sprite = document.createElement('div');
    sprite.className = 'soot-sprite';
    sprite.style.left = (5 + Math.random() * 75) + '%';
    sprite.style.top = (5 + Math.random() * 75) + '%';
    sprite.style.animationDelay = (Math.random() * 5) + 's';
    sprite.style.animationDuration = (4 + Math.random() * 3) + 's';
    const size = 12 + Math.random() * 8;
    sprite.style.width = size + 'px';
    sprite.style.height = size + 'px';
    container.appendChild(sprite);
  }
}

function initMagicDust() {
  const container = document.getElementById('spritesContainer');
  if (!container) return;
  for (let i = 0; i < 18; i++) {
    const dust = document.createElement('div');
    dust.className = 'magic-dust';
    dust.style.left = Math.random() * 100 + '%';
    dust.style.top = (10 + Math.random() * 70) + '%';
    dust.style.animationDelay = (Math.random() * 10) + 's';
    dust.style.animationDuration = (6 + Math.random() * 8) + 's';
    const size = 2 + Math.random() * 4;
    dust.style.width = size + 'px';
    dust.style.height = size + 'px';
    dust.style.opacity = (0.2 + Math.random() * 0.5);
    container.appendChild(dust);
  }
}

// ========================
// Init
// ========================

initDateDisplay();
initRainDecoration();
initSootSprites();
initMagicDust();
loadTodayStats();
progressFill.style.strokeDasharray = CIRCUMFERENCE;

// Init focus duration selector
const savedDuration = parseInt(localStorage.getItem('pomodoro_focusDuration')) || 25;
focusDuration = savedDuration;
document.querySelectorAll('.duration-option').forEach(btn => {
  btn.classList.toggle('active', parseInt(btn.dataset.minutes) === savedDuration);
});
// Hide selector if not in focus mode
const selector = document.getElementById('focusDurationSelector');
if (selector && currentMode !== 'focus') {
  selector.style.display = 'none';
}

updateDisplay();
