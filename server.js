require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { GoogleGenAI } = require('@google/genai');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

// ─── Storage helpers ────────────────────────────────────────────
function readJSON(filename, fallback = null) {
    const filepath = path.join(DATA_DIR, filename);
    if (!fs.existsSync(filepath)) return fallback;
    return JSON.parse(fs.readFileSync(filepath, 'utf8'));
}

function writeJSON(filename, data) {
    const filepath = path.join(DATA_DIR, filename);
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf8');
}

const LIBRARY = readJSON('verse-library.json', []);

// ─── Content definitions ────────────────────────────────────────
const MOODS = [
    { key: 'peace', label: 'Peaceful', emoji: '🕊️' },
    { key: 'anxiety', label: 'Anxious', emoji: '😰' },
    { key: 'anger', label: 'Angry', emoji: '🔥' },
    { key: 'sadness', label: 'Sad', emoji: '🌧️' },
    { key: 'confusion', label: 'Confused', emoji: '🌀' },
    { key: 'gratitude', label: 'Grateful', emoji: '🙏' },
    { key: 'focus', label: 'Need focus', emoji: '🎯' },
    { key: 'energy', label: 'Low energy', emoji: '🔋' }
];

const CHIPS = [
    { key: 'peace', label: 'Peace' },
    { key: 'anxiety', label: 'Anxiety' },
    { key: 'anger', label: 'Anger' },
    { key: 'sadness', label: 'Sadness' },
    { key: 'focus', label: 'Focus at work' },
    { key: 'purpose', label: 'Purpose' },
    { key: 'confidence', label: 'Confidence' },
    { key: 'health', label: 'Health' },
    { key: 'relationships', label: 'Relationships' },
    { key: 'forgiveness', label: 'Forgiveness' },
    { key: 'speech', label: 'My words' },
    { key: 'discipline', label: 'Discipline' },
    { key: 'surrender', label: 'Letting go' },
    { key: 'grief', label: 'Loss & grief' },
    { key: 'success', label: 'Success' },
    { key: 'energy', label: 'Energy' }
];

// ─── Date / selection helpers ───────────────────────────────────
function dayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function hashString(value) {
    let hash = 7;
    for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) % 100000007;
    return hash;
}

function verseForDay(dateStr) {
    return LIBRARY[hashString(dateStr) % LIBRARY.length];
}

function verseForTopic(topic) {
    const needle = (topic || '').toLowerCase().trim();
    if (needle) {
        const matches = LIBRARY.filter(v =>
            v.topics.includes(needle) ||
            v.topics.some(t => needle.includes(t)) ||
            needle.includes(v.id)
        );
        if (matches.length) return matches[hashString(needle) % matches.length];
    }
    return verseForDay(dayKey());
}

function buildWhatsappMessage(v) {
    return [
        `🕉️ *Bhagavad Gita — Chapter ${v.chapter}, Verse ${v.verse}*`,
        '',
        v.sloka,
        '',
        `🇬🇧 *English:* ${v.english.translation}`,
        '',
        `🇮🇳 *ಕನ್ನಡ:* ${v.kannada.translation}`,
        '',
        v.action ? `💡 *Today's action:* ${v.action}` : '',
        '',
        'Have a peaceful and purposeful day! 🙏'
    ].filter(line => line !== undefined).join('\n').replace(/\n{3,}/g, '\n\n');
}

function shapeVerse(v, extra = {}) {
    return {
        id: v.id,
        chapter: v.chapter,
        verse: v.verse,
        topics: v.topics,
        sloka: v.sloka,
        transliteration: v.transliteration,
        english: v.english,
        kannada: v.kannada,
        action: v.action || '',
        whatsappMessage: v.whatsappMessage || buildWhatsappMessage(v),
        source: 'library',
        ...extra
    };
}

function matchesQuery(v, query) {
    const haystack = [
        v.id,
        `chapter ${v.chapter} verse ${v.verse}`,
        v.sloka,
        v.transliteration,
        v.english.translation,
        v.english.explanation,
        v.kannada.translation,
        v.kannada.explanation,
        v.topics.join(' ')
    ].join(' ').toLowerCase();
    return haystack.includes(query);
}

function calculateStreak(checkins) {
    const days = new Set(checkins.map(c => c.date));
    const cursor = new Date();
    if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (days.has(dayKey(cursor))) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
}

function buildStats() {
    const checkins = readJSON('checkins.json', []);
    const history = readJSON('history.json', []);
    const favorites = readJSON('favorites.json', []);
    const journal = readJSON('journal.json', []);
    const moodCounts = {};
    checkins.forEach(c => { moodCounts[c.mood] = (moodCounts[c.mood] || 0) + 1; });
    const today = dayKey();
    const todayCheckin = checkins.filter(c => c.date === today).pop();

    const last7 = [];
    for (let i = 6; i >= 0; i--) {
        const day = new Date();
        day.setDate(day.getDate() - i);
        const key = dayKey(day);
        const entry = checkins.filter(c => c.date === key).pop();
        last7.push({ date: key, mood: entry ? entry.mood : null });
    }

    return {
        date: today,
        last7,
        streak: calculateStreak(checkins),
        totalCheckins: checkins.length,
        checkedInToday: Boolean(todayCheckin),
        todayMood: todayCheckin ? todayCheckin.mood : null,
        versesRead: history.length,
        favorites: favorites.length,
        journalEntries: journal.length,
        moodCounts
    };
}

// ─── WhatsApp delivery (TextMeBot) ──────────────────────────────
async function sendToWhatsApp(text) {
    const recipient = process.env.WHATSAPP_PHONE;
    const apikey = process.env.TEXTMEBOT_API_KEY;
    if (!recipient || !apikey) {
        return { delivered: false, reason: 'WHATSAPP_PHONE or TEXTMEBOT_API_KEY is not configured' };
    }
    const url = `http://api.textmebot.com/send.php?recipient=${encodeURIComponent(recipient)}&apikey=${encodeURIComponent(apikey)}&text=${encodeURIComponent(text)}`;
    try {
        const res = await fetch(url);
        const body = (await res.text()).trim();
        // TextMeBot returns HTTP 200 even for errors, so inspect the body.
        const lowered = body.toLowerCase();
        const failed = !res.ok || lowered.includes('addphone.php') || lowered.includes('dont have any whatsapp') || lowered.includes('invalid api');
        return failed ? { delivered: false, response: body } : { delivered: true, response: body };
    } catch (err) {
        return { delivered: false, reason: err.message };
    }
}

// ─── Daily verse delivery (scheduled) ───────────────────────────
const DAILY_SEND_HOUR = Number(process.env.DAILY_SEND_HOUR) || 7;

async function sendDailyVerse() {
    const verse = shapeVerse(verseForDay(dayKey()));
    const result = await sendToWhatsApp(verse.whatsappMessage);
    if (result.delivered) console.log(`✅ Daily Gita verse ${verse.id} sent to ${process.env.WHATSAPP_PHONE}`);
    else console.error('⚠️ Daily Gita verse delivery failed:', result.reason || result.response);
    return { verse, result };
}

function scheduleDailyVerse() {
    const now = new Date();
    const next = new Date(now);
    next.setHours(DAILY_SEND_HOUR, 0, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    const delay = next - now;
    console.log(`⏰ Daily Gita verse scheduled for ${next.toLocaleString()} (in ${Math.round(delay / 60000)} min)`);
    setTimeout(async () => {
        await sendDailyVerse();
        scheduleDailyVerse();
    }, delay).unref();
}

// ─── Gemini AI generation ───────────────────────────────────────
async function generateGitaContent(topic) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY not set');

    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are a Bhagavad Gita expert.
Provide a relevant Sanskrit Sloka based on the topic: "${topic || 'Daily Motivation'}".
STRICT OUTPUT FORMAT:
Provide the output in JSON format with these keys:
1. "chapter": Number,
2. "verse": Number,
3. "sloka": "Sanskrit text",
4. "transliteration": "English pronunciation",
5. "english": { "translation": "...", "explanation": "..." },
6. "kannada": { "translation": "...", "explanation": "..." },
7. "action": "One concrete, practical action the reader can do today to live this verse (max 20 words)",
8. "whatsappMessage": "A beautiful formatted message with emojis containing both English and Kannada meanings."

Ensure the Kannada translation is accurate and meaningful.
Return ONLY the JSON. No markdown.`;

    console.log('📡 Calling Gemini AI for Gita Sloka...');
    const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt
    });

    const text = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(text);
    parsed.id = `${parsed.chapter}.${parsed.verse}`;
    parsed.topics = topic ? [topic.toLowerCase()] : [];
    return parsed;
}

// ─── API Endpoints ──────────────────────────────────────────────
app.get('/api/config', (req, res) => {
    res.json({ success: true, date: dayKey(), moods: MOODS, chips: CHIPS });
});

app.get('/api/verse-of-the-day', (req, res) => {
    res.json({ success: true, date: dayKey(), data: shapeVerse(verseForDay(dayKey())) });
});

app.get('/api/library', (req, res) => {
    const query = (req.query.q || '').toLowerCase().trim();
    const items = query ? LIBRARY.filter(v => matchesQuery(v, query)) : LIBRARY;
    res.json({ success: true, total: LIBRARY.length, count: items.length, data: items.map(v => shapeVerse(v)) });
});

app.get('/api/search', (req, res) => {
    const query = (req.query.q || '').toLowerCase().trim();
    if (!query) return res.json({ success: true, count: 0, data: [] });

    const library = LIBRARY.filter(v => matchesQuery(v, query))
        .map(v => shapeVerse(v, { origin: 'library' }));

    const favorites = readJSON('favorites.json', [])
        .filter(f => matchesQuery({ ...f, topics: f.topics || [] }, query))
        .map(f => ({ ...f, origin: 'favorite' }));

    const history = readJSON('history.json', [])
        .filter(h => matchesQuery({ ...h.data, topics: h.data.topics || [] }, query))
        .map(h => ({ ...h.data, timestamp: h.timestamp, origin: 'history' }));

    res.json({ success: true, count: library.length + favorites.length + history.length, data: [...favorites, ...library, ...history] });
});

app.get('/api/stats', (req, res) => {
    res.json({ success: true, data: buildStats() });
});

app.post('/api/checkin', (req, res) => {
    const mood = (req.body.mood || '').toLowerCase().trim();
    if (!mood) return res.status(400).json({ success: false, error: 'mood is required' });

    const checkins = readJSON('checkins.json', []);
    const today = dayKey();
    const record = { id: uuidv4(), date: today, mood, timestamp: new Date().toISOString() };
    const existing = checkins.findIndex(c => c.date === today);
    if (existing >= 0) checkins[existing] = record;
    else checkins.push(record);
    writeJSON('checkins.json', checkins);

    const verse = shapeVerse(verseForTopic(mood), { matchedMood: mood });
    res.json({ success: true, data: verse, stats: buildStats() });
});

app.post('/api/generate-sloka', async (req, res) => {
    const topic = (req.body.topic || '').trim();

    // Content comes from the AI API only — no fallback content is substituted.
    let verse;
    try {
        verse = await generateGitaContent(topic);
    } catch (error) {
        console.error('❌ Gemini AI error:', error.message);
        return res.status(502).json({ success: false, error: `Gemini API request failed: ${error.message}` });
    }

    const history = readJSON('history.json', []);
    const record = {
        id: uuidv4(),
        topic: topic || 'Daily Motivation',
        data: verse,
        timestamp: new Date().toISOString()
    };
    history.push(record);
    writeJSON('history.json', history);

    sendToWhatsApp(verse.whatsappMessage)
        .then(result => { if (!result.delivered) console.error('⚠️ WhatsApp delivery failed:', result.reason || result.response); });

    res.json({ success: true, data: verse });
});

app.get('/api/history', (req, res) => {
    const limit = Number(req.query.limit) || 50;
    const history = readJSON('history.json', []);
    res.json({ success: true, data: history.slice(-limit).reverse() });
});

app.delete('/api/history/:id', (req, res) => {
    const history = readJSON('history.json', []);
    writeJSON('history.json', history.filter(h => h.id !== req.params.id));
    res.json({ success: true });
});

app.get('/api/favorites', (req, res) => {
    res.json({ success: true, data: readJSON('favorites.json', []).slice().reverse() });
});

app.post('/api/favorites', (req, res) => {
    const verse = req.body.verse;
    if (!verse || !verse.id) return res.status(400).json({ success: false, error: 'verse is required' });

    const favorites = readJSON('favorites.json', []);
    const index = favorites.findIndex(f => f.id === verse.id);
    let favorited;

    if (index >= 0) {
        favorites.splice(index, 1);
        favorited = false;
    } else {
        favorites.push({ ...verse, savedAt: new Date().toISOString() });
        favorited = true;
    }

    writeJSON('favorites.json', favorites);
    res.json({ success: true, favorited, total: favorites.length });
});

app.delete('/api/favorites/:id', (req, res) => {
    const favorites = readJSON('favorites.json', []);
    writeJSON('favorites.json', favorites.filter(f => f.id !== req.params.id));
    res.json({ success: true, total: favorites.length - 1 });
});

app.get('/api/journal', (req, res) => {
    res.json({ success: true, data: readJSON('journal.json', []).slice().reverse() });
});

app.post('/api/journal', (req, res) => {
    const { verseId, verseRef, mood, text } = req.body;
    if (!text || !String(text).trim()) return res.status(400).json({ success: false, error: 'text is required' });

    const entries = readJSON('journal.json', []);
    const entry = {
        id: uuidv4(),
        verseId: verseId || null,
        verseRef: verseRef || '',
        mood: mood || '',
        text: String(text).trim(),
        timestamp: new Date().toISOString()
    };
    entries.push(entry);
    writeJSON('journal.json', entries);
    res.json({ success: true, data: entry, stats: buildStats() });
});

app.delete('/api/journal/:id', (req, res) => {
    const entries = readJSON('journal.json', []);
    writeJSON('journal.json', entries.filter(e => e.id !== req.params.id));
    res.json({ success: true });
});

app.post('/api/send-whatsapp', async (req, res) => {
    const { message } = req.body;
    if (!message) return res.status(400).json({ success: false, error: 'message is required' });
    const result = await sendToWhatsApp(message);
    res.json({ success: result.delivered, ...result });
});

app.post('/api/send-daily-verse', async (req, res) => {
    const { verse, result } = await sendDailyVerse();
    res.json({ success: result.delivered, verse: verse.id, ...result });
});

app.listen(PORT, () => {
    console.log(`🕉️ Bhagavad Gita Agent running on http://localhost:${PORT}`);
    console.log(`📖 ${LIBRARY.length} verses loaded in the local library`);
    scheduleDailyVerse();
});
