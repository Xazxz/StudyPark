/* =====================================================
   StudyPark — app.js  (v2 — Indonesian + Smart Engine)
   ===================================================== */

'use strict';

// ─── PDF.js Worker ───────────────────────────────────
pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// ─── State ───────────────────────────────────────────
const State = {
    pdfText: '',
    filename: '',
    questions: [],
    qCount: 10,
    qType: 'multiple',
    difficulty: 'easy',
    currentQ: 0,
    answers: [],
    score: 0,
};

// ─── DOM Refs ─────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const screens = {
    landing: $('screen-landing'),
    loading: $('screen-loading'),
    quiz: $('screen-quiz'),
    results: $('screen-results'),
};

// ─── Screen Router ────────────────────────────────────
function showScreen(name) {
    Object.keys(screens).forEach((k) => screens[k].classList.remove('active'));
    setTimeout(() => screens[name].classList.add('active'), 20);
}

// ─── Three.js Background ──────────────────────────────
function loadBg() {
    const s = document.createElement('script');
    s.src = 'bg.js';
    document.body.appendChild(s);
}

// ─── Settings ─────────────────────────────────────────
$('q-minus').addEventListener('click', () => {
    if (State.qCount > 3) {
        State.qCount--;
        $('q-count').textContent = State.qCount;
    }
});
$('q-plus').addEventListener('click', () => {
    if (State.qCount < 30) {
        State.qCount++;
        $('q-count').textContent = State.qCount;
    }
});

document.querySelectorAll('#q-type-group .toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('#q-type-group .toggle-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        State.qType = btn.dataset.type;
    });
});

document.querySelectorAll('#diff-group .toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('#diff-group .toggle-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        State.difficulty = btn.dataset.diff;
    });
});

// ─── PDF Upload ───────────────────────────────────────
const uploadZone = $('upload-zone');
const pdfInput = $('pdf-input');

uploadZone.addEventListener('click', (e) => {
    if (e.target.tagName !== 'LABEL' && e.target.tagName !== 'INPUT') pdfInput.click();
});
uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file && file.type === 'application/pdf') handlePDF(file);
    else showToast('Harap gunakan file PDF yang valid.');
});
pdfInput.addEventListener('change', () => { if (pdfInput.files[0]) handlePDF(pdfInput.files[0]); });

async function handlePDF(file) {
    State.filename = file.name;
    $('upload-inner').style.display = 'none';
    const prog = $('upload-progress');
    prog.classList.add('visible');
    $('progress-label').textContent = 'Lagi baca PDF…';
    setProgress(0);

    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const numPages = pdf.numPages;
        let fullText = '';

        for (let i = 1; i <= numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            // Reconstruct text with proper line breaks using transform info
            const items = content.items;
            let lastY = null;
            let pageText = '';
            for (const item of items) {
                const y = Math.round(item.transform[5]);
                if (lastY !== null && Math.abs(y - lastY) > 5) pageText += '\n';
                pageText += item.str + ' ';
                lastY = y;
            }
            fullText += pageText + '\n\n';
            setProgress((i / numPages) * 100);
            $('progress-label').textContent = `Halaman ${i} dari ${numPages}…`;
        }

        State.pdfText = fullText.trim();
        setProgress(100);
        $('progress-label').textContent = `✓ ${file.name} siap dipakai!`;

        await delay(600);
        $('generate-btn').disabled = false;
        $('generate-btn').querySelector('.cta-text').textContent = `Generate ${State.qCount} Soal →`;

    } catch (err) {
        console.error(err);
        $('progress-label').textContent = '✗ Gagal baca PDF-nya. Coba file lain ya.';
        $('upload-inner').style.display = 'flex';
        prog.classList.remove('visible');
    }
}

function setProgress(pct) { $('progress-bar').style.width = pct + '%'; }

// ─── Generate Questions ───────────────────────────────
$('generate-btn').addEventListener('click', async () => {
    if (!State.pdfText) { showToast('Harap gunakan file PDF yang valid.'); return; }
    showScreen('loading');
    await delay(100);
    await generateQuestions();
});

async function generateQuestions() {
    const log = $('loading-log');
    const sub = $('loading-sub');

    const logLines = [
        '> nyari konten penting…',
        '> baca kalimat-kalimat kunci…',
        '> identifikasi topik utama…',
        '> susun bank soal…',
        '> cek validasi jawaban…',
        '> hampir selesai nih…',
    ];

    async function addLog(txt, ms = 400) {
        await delay(ms);
        const el = document.createElement('div');
        el.className = 'log-line';
        el.textContent = txt;
        log.appendChild(el);
        log.scrollTop = log.scrollHeight;
    }

    sub.textContent = 'Lagi analisis dokumennya…';
    for (const line of logLines) await addLog(line, 360);
    sub.textContent = 'Hampir jadi nih…';
    await delay(300);

    State.questions = buildQuestions(
        State.pdfText, State.qCount, State.qType, State.difficulty
    );
    State.answers = new Array(State.questions.length).fill(null);
    State.score = 0;
    State.currentQ = 0;

    await delay(400);
    buildQuizUI();
    showScreen('quiz');
}

// ═══════════════════════════════════════════════════════
//   SMART QUESTION GENERATION ENGINE (v2)
// ═══════════════════════════════════════════════════════

/**
 * STEP 1: Pre-process the raw PDF text into clean paragraphs.
 * Filters out headers, table-of-contents lines, page numbers, etc.
 */
function preprocessText(raw) {
    const lines = raw.split('\n');
    const cleaned = [];

    for (let line of lines) {
        line = line.trim();

        // Skip blank lines
        if (!line) continue;

        // Skip page numbers (lone numbers, "Hal. 3", "- 5 -", etc.)
        if (/^[\s\-–—]*\d{1,4}[\s\-–—]*$/.test(line)) continue;
        if (/^(hal|hlm|page|hal\.|pg\.?)\s*\d+$/i.test(line)) continue;

        // Skip very long ALL-CAPS lines (titles / section headers)
        const upperRatio = (line.match(/[A-Z]/g) || []).length / (line.replace(/\s/g, '').length || 1);
        if (line.length < 80 && upperRatio > 0.55) continue;

        // Skip TOC-like lines (dots/dashes leading to page numbers)
        if (/\.{3,}\s*\d+$/.test(line)) continue;
        if (/……+\d+$/.test(line)) continue;
        if (/^(bab|chapter|section|bagian)\s+[\divxlc]+/i.test(line)) continue;

        // Skip very short lines (likely headers/captions)
        if (line.length < 35) continue;

        // Skip lines that are mostly numbers/special chars (tables, equations)
        const letterRatio = (line.match(/[a-zA-Z\u00C0-\u024F\u0041-\u007A\u0430-\u044F]/g) || []).length / line.length;
        if (letterRatio < 0.45) continue;

        cleaned.push(line);
    }

    return cleaned.join(' ');
}

/**
 * STEP 2: Segment cleaned text into proper sentences.
 */
function segmentSentences(text) {
    // Split on sentence-ending punctuation followed by a capital letter or space
    const raw = text
        .replace(/\s+/g, ' ')
        .split(/(?<=[.!?])\s+(?=[A-Z\u00C0-\u024F\u0041-\u007A\u0430-\u044F])/);

    return raw
        .map(s => s.trim())
        .filter(s => {
            if (s.length < 50 || s.length > 800) return false;
            // Must contain a verb-like or content word pattern
            const wordCount = s.split(/\s+/).length;
            if (wordCount < 8) return false;
            // Filter out lines that are still mostly headers (ratio check)
            const upperRatio = (s.match(/[A-Z]/g) || []).length / (s.replace(/\s/g, '').length || 1);
            if (upperRatio > 0.4) return false;
            return true;
        });
}

/**
 * STEP 3: Smart Content Classifier
 * Detects if a sentence/paragraph is likely FRONT-MATTER (Kata Pengantar, Daftar Isi, Profil Penulis)
 * vs ACTUAL STUDY MATERIAL.
 */
function isStudyMaterial(s) {
    const sLow = s.toLowerCase();

    // 1. Definite Front-Matter / Back-Matter Keywords (Immediate Reject)
    const rejectPhrases = [
        'puji syukur', 'terima kasih kepada', 'kata pengantar', 'daftar isi',
        'hak cipta dilindungi', 'penulis berharap', 'buku ini disusun',
        'tujuan penulisan', 'mohon maaf', 'kritik dan saran', 'cetakan pertama',
        'penerbit', 'isbn', 'profil penulis', 'riwayat hidup', 'buku ini merupakan',
        'dengan rahmat', 'karya ilmiah ini', 'makalah ini', 'pembaca yang budiman',
        'diperbanyak tanpa izin', 'all rights reserved', 'prakata'
    ];
    for (const phrase of rejectPhrases) {
        if (sLow.includes(phrase)) return false;
    }

    // 2. Formatting / Signature patterns (e.g., "Jakarta, 12 Agustus 2023", "Penulis")
    if (/^[A-Z][a-z]+,\s*\d{1,2}\s+[A-Z][a-z]+\s+\d{4}/.test(s)) return false; // Date signatures
    if (s.length < 100 && sLow.includes('penulis')) return false;

    // 3. Needs to sound like a fact or explanation.
    // Look for definitional words: adalah, yaitu, merupakan, terdiri dari, berfungsi, disebut
    const studyIndicators = ['adalah', 'yaitu', 'yakni', 'merupakan', 'berfungsi', 'disebut', 'terdiri dari', 'dibagi menjadi', 'artinya', 'berarti', 'meliputi', 'contohnya', 'misalnya'];
    let hasStudyIndicator = false;
    for (const ind of studyIndicators) {
        if (sLow.match(new RegExp(`\\b${ind}\\b`))) {
            hasStudyIndicator = true;
            break;
        }
    }

    // If it doesn't have a strong indicator, we need it to have a high density of substantive words to pass
    if (!hasStudyIndicator) {
        const words = sLow.split(/\s+/);
        const substantive = words.filter(w => w.length > 4 && !STOPWORDS_ID.has(w)).length;
        if (substantive < 12) return false; // Not enough meat to be a good factual question without indicators
    }

    return true;
}

/**
 * STEP 4: Score sentences by information density.
 */
function scoreSentence(s) {
    const words = s.toLowerCase().split(/\s+/);
    const unique = new Set(words.filter(w => w.length > 3 && !STOPWORDS_ID.has(w)));
    // Prefer sentences with medium length (not too short, not wall-of-text)
    const lenScore = Math.min(s.length / 300, 1);
    const uniqueScore = Math.min(unique.size / 20, 1);

    // Boost score if it contains definitional words
    let indicatorBoost = 0;
    if (/\b(adalah|yaitu|yakni|merupakan|disebut|terdiri dari)\b/i.test(s)) {
        indicatorBoost = 0.5;
    }

    return (lenScore * 0.4) + (uniqueScore * 0.4) + indicatorBoost;
}

/**
 * MAIN: Build all questions from text
 */
function buildQuestions(rawText, count, type, difficulty) {
    const cleaned = preprocessText(rawText);
    const allSentences = segmentSentences(cleaned);

    // Filter out non-study material (preamble, author bios)
    const sentences = allSentences.filter(isStudyMaterial);

    if (sentences.length === 0) {
        // Fallback: return a message question
        return [{
            type: 'open',
            question: 'PDF ini kayaknya nggak bisa dibaca teksnya. Coba upload file lain ya!',
            correct: null,
            explanation: '',
        }];
    }

    // Score and sort sentences
    const scored = sentences
        .map(s => ({ s, score: scoreSentence(s) }))
        .sort((a, b) => b.score - a.score);

    // Spread selection across whole document (not just top-scoring = top of doc)
    const topN = scored.slice(0, Math.min(scored.length, count * 4));
    const spreadPool = spreadSample(topN.map(x => x.s), Math.min(count * 2, topN.length));

    // Deduplicate overlapping sentences
    const deduped = [];
    for (const s of spreadPool) {
        if (!deduped.some(d => similarity(d, s) > 0.55)) deduped.push(s);
        if (deduped.length >= count) break;
    }

    const selected = deduped.slice(0, count);

    // Build word frequency map for distractors
    const wordFreq = buildWordFreq(cleaned);

    return selected.map((sentence, idx) =>
        buildOneQuestion(sentence, wordFreq, idx, type, difficulty)
    );
}

function buildOneQuestion(sentence, wordFreq, idx, type, difficulty) {
    if (type === 'truefalse') return buildTFQuestion(sentence, wordFreq, difficulty);
    if (type === 'open') return buildOpenQuestion(sentence, difficulty);
    return buildMCQQuestion(sentence, wordFreq, difficulty);
}

// ─── MCQ Builder ─────────────────────────────────────
function buildMCQQuestion(sentence, wordFreq, difficulty) {
    // Extract NOUN-LIKE key terms: capitalized or substantive Indonesian words
    const tokens = sentence.match(/\b[A-Za-z\u00C0-\u024F]{4,}\b/g) || [];
    const candidates = tokens.filter(w => !STOPWORDS_ID.has(w.toLowerCase()));

    if (candidates.length < 2) return buildOpenQuestion(sentence, difficulty);

    // Pick the best candidate: prefer proper nouns or longer meaningful words
    const keyTerms = candidates
        .filter((w, i, arr) => arr.indexOf(w) === i) // unique
        .sort((a, b) => {
            const aScore = (wordFreq[b.toLowerCase()] || 0) * 0.3 + b.length * 0.7;
            const bScore = (wordFreq[a.toLowerCase()] || 0) * 0.3 + a.length * 0.7;
            return aScore - bScore;
        });

    // Try to pick a term in the middle/latter part of the sentence (not the first word = topic)
    const answer = keyTerms.find(w => sentence.indexOf(w) > sentence.length * 0.3) || keyTerms[0];

    // Build question style based on difficulty
    let questionText;
    if (difficulty === 'easy') {
        const blanked = sentence.replace(new RegExp(`\\b${escapeRegex(answer)}\\b`), '___________');
        questionText = `Lengkapi kalimat berikut:\n\n"${blanked}"`;
    } else if (difficulty === 'med') {
        questionText = `Berdasarkan teks, apa yang dimaksud dengan konsep dalam kalimat berikut?\n\n"${truncate(sentence, 220)}"`;
    } else {
        questionText = `Manakah istilah yang paling tepat untuk melengkapi pernyataan berikut?\n\n"${truncate(sentence.replace(new RegExp(`\\b${escapeRegex(answer)}\\b`), '___________'), 280)}"`;
    }

    // Distractors: frequency-similar words of similar length, NOT stopwords
    const distractors = getSmartDistractors(wordFreq, answer, 3);
    if (distractors.length < 3) return buildOpenQuestion(sentence, difficulty);

    const options = shuffleArray([capitalizeFirst(answer), ...distractors.map(capitalizeFirst)]);
    const correctIdx = options.findIndex(o => o.toLowerCase() === answer.toLowerCase());

    return {
        type: 'multiple',
        question: questionText,
        options,
        correct: correctIdx,
        explanation: `Jawaban yang bener adalah "${capitalizeFirst(answer)}". Kata ini muncul di teks: "${truncate(sentence, 150)}"`,
    };
}

// ─── Open Answer Builder ──────────────────────────────
function buildOpenQuestion(sentence, difficulty) {
    const starters = {
        easy: [
            'Jelaskan dengan kata-kata sendiri apa yang dimaksud dalam teks berikut:',
            'Apa yang dibahas dalam kalimat berikut? Jelaskan secara singkat:',
            'Rangkum isi kalimat berikut:',
        ],
        med: [
            'Jelaskan konsep yang terkandung dalam pernyataan berikut:',
            'Apa signifikansi dari informasi dalam kalimat berikut?',
            'Bagaimana Anda menjelaskan ide pokok dari teks berikut?',
        ],
        hard: [
            'Analisis secara kritis pernyataan berikut dan kaitkan dengan konsep yang Anda pelajari:',
            'Apa implikasi dari pernyataan berikut? Berikan penjelasan mendalam:',
            'Bandingkan dan kontraskan konsep yang disebutkan dalam teks berikut:',
        ],
    };
    const pool = starters[difficulty] || starters.easy;
    const starter = pool[Math.floor(Math.random() * pool.length)];

    return {
        type: 'open',
        question: `${starter}\n\n"${truncate(sentence, 280)}"`,
        correct: null,
        explanation: `Contoh jawaban: ${truncate(sentence, 200)}`,
    };
}

// ─── True/False Builder ───────────────────────────────
function buildTFQuestion(sentence, wordFreq, difficulty) {
    const makeFalse = Math.random() > 0.45;
    let statement = sentence;
    let isTrue = true;

    if (makeFalse) {
        const tokens = sentence.match(/\b[A-Za-z\u00C0-\u024F]{4,}\b/g) || [];
        const candidates = tokens.filter(w => !STOPWORDS_ID.has(w.toLowerCase()));

        if (candidates.length > 0) {
            const wordToReplace = candidates[Math.floor(candidates.length * 0.5)];
            const distractors = getSmartDistractors(wordFreq, wordToReplace, 1);
            if (distractors.length > 0) {
                statement = sentence.replace(
                    new RegExp(`\\b${escapeRegex(wordToReplace)}\\b`),
                    distractors[0]
                );
                isTrue = false;
            }
        }
    }

    return {
        type: 'truefalse',
        question: `Benar atau Salah?\n\n"${truncate(statement, 300)}"`,
        correct: isTrue ? 'true' : 'false',
        explanation: isTrue
            ? 'Pernyataan ini BENER sesuai dokumen! ✓'
            : `Salah nih! Teks aslinya bilang: "${truncate(sentence, 200)}"`,
    };
}

// ─── Smart Distractors ────────────────────────────────
function buildWordFreq(text) {
    const freq = {};
    (text.match(/\b[A-Za-z\u00C0-\u024F]{4,}\b/g) || []).forEach(w => {
        const k = w.toLowerCase();
        if (!STOPWORDS_ID.has(k)) freq[k] = (freq[k] || 0) + 1;
    });
    return freq;
}

function getSmartDistractors(wordFreq, answer, n) {
    const ansLow = answer.toLowerCase();
    const ansLen = answer.length;

    // Sort by frequency (medium-freq words make better distractors than very-rare or very-common)
    const sorted = Object.entries(wordFreq)
        .filter(([k, v]) => {
            return k !== ansLow &&
                k.length >= ansLen - 3 &&
                k.length <= ansLen + 6 &&
                v >= 2 && // must appear more than once (real content words)
                !STOPWORDS_ID.has(k) &&
                // Not just the answer with different case or +s
                levenshtein(k, ansLow) > 2;
        })
        .sort((a, b) => {
            // Prefer words with similar frequency to the answer
            const ansFreq = wordFreq[ansLow] || 1;
            const da = Math.abs(a[1] - ansFreq);
            const db = Math.abs(b[1] - ansFreq);
            return da - db;
        })
        .map(([k]) => capitalizeFirst(k));

    return shuffleArray(sorted.slice(0, 20)).slice(0, n);
}

// Levenshtein distance (to avoid near-duplicate distractors)
function levenshtein(a, b) {
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i || j));
    for (let i = 1; i <= m; i++)
        for (let j = 1; j <= n; j++)
            dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    return dp[m][n];
}

// ─── Quiz UI Builder ──────────────────────────────────
function buildQuizUI() {
    const wrap = $('qcard-wrap');
    wrap.innerHTML = '';
    const dots = $('progress-dots');
    dots.innerHTML = '';

    State.questions.forEach((q, i) => {
        const card = buildQCard(q, i);
        wrap.appendChild(card);

        const dot = document.createElement('div');
        dot.className = 'p-dot' + (i === 0 ? ' current' : '');
        dot.dataset.idx = i;
        dot.addEventListener('click', () => goToQuestion(i));
        dots.appendChild(dot);
    });

    $('sidebar-filename').textContent = truncate(State.filename, 20);
    $('sidebar-qcount').textContent = State.questions.length;
    updateSidebarProgress();
    updateNav();
    activateCard(0);
}

function buildQCard(q, idx) {
    const card = document.createElement('div');
    card.className = 'qcard';
    card.id = `qcard-${idx}`;

    const header = `
    <div class="q-header">
      <span class="q-num">// Soal ${idx + 1} dari ${State.questions.length}</span>
      <span class="q-type-badge">${typeLabel(q.type)}</span>
    </div>
    <p class="q-text">${escapeHTML(q.question)}</p>`;

    let body = '';
    if (q.type === 'multiple') {
        body = `<div class="q-options">` + q.options.map((opt, oi) => `
      <button class="q-option" onclick="selectOption(this,${idx},${oi})">
        <span class="opt-key">${String.fromCharCode(65 + oi)}</span>
        ${escapeHTML(opt)}
      </button>`).join('') + `</div>`;
    } else if (q.type === 'open') {
        body = `
      <textarea class="q-open-input" id="open-${idx}" placeholder="Tulis jawaban kamu di sini…"></textarea>
      <button class="check-btn" onclick="checkOpen(${idx})">Check Answer</button>`;
    } else if (q.type === 'truefalse') {
        body = `<div class="tf-group">
      <button class="tf-btn" data-val="true" onclick="selectTF(this,${idx},'true')">✓ Bener</button>
      <button class="tf-btn" data-val="false" onclick="selectTF(this,${idx},'false')">✗ Salah</button>
    </div>`;
    }

    card.innerHTML = header + body + `<div class="q-feedback" id="feedback-${idx}"></div>`;
    return card;
}

function typeLabel(type) {
    return { multiple: 'Multiple Choice', open: 'Essay', truefalse: 'True / False' }[type] || type;
}

// ─── Answer Logic ─────────────────────────────────────
window.selectOption = function (btn, qIdx, oIdx) {
    const q = State.questions[qIdx];
    if (State.answers[qIdx] !== null) return;
    btn.closest('.q-options').querySelectorAll('.q-option').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    const isCorrect = oIdx === q.correct;
    State.answers[qIdx] = isCorrect ? 'correct' : 'wrong';
    if (isCorrect) State.score++;
    updateSidebarProgress();
    btn.closest('.q-options').querySelectorAll('.q-option').forEach((b, i) => {
        b.disabled = true;
        if (i === q.correct) b.classList.add('correct');
        if (b === btn && !isCorrect) b.classList.add('wrong');
    });
    showFeedback(qIdx, isCorrect, q.explanation);
    updateDots();
};

window.selectTF = function (btn, qIdx, val) {
    const q = State.questions[qIdx];
    if (State.answers[qIdx] !== null) return;
    const isCorrect = val === q.correct;
    State.answers[qIdx] = isCorrect ? 'correct' : 'wrong';
    if (isCorrect) State.score++;
    updateSidebarProgress();
    btn.closest('.tf-group').querySelectorAll('.tf-btn').forEach(b => {
        b.disabled = true;
        if (b.dataset.val === q.correct) b.classList.add('correct');
        else b.classList.add('wrong');
    });
    showFeedback(qIdx, isCorrect, q.explanation);
    updateDots();
};

window.checkOpen = function (qIdx) {
    const q = State.questions[qIdx];
    const input = $(`open-${qIdx}`);
    if (!input.value.trim()) return;
    if (State.answers[qIdx] !== null) return;
    State.answers[qIdx] = 'open';
    input.disabled = true;
    updateSidebarProgress();
    const fb = $(`feedback-${qIdx}`);
    fb.innerHTML = `<strong style="color:var(--accent)">// sample_answer:</strong> ${escapeHTML(q.explanation)}`;
    fb.classList.add('visible');
    updateDots();
};

function showFeedback(qIdx, isCorrect, explanation) {
    const fb = $(`feedback-${qIdx}`);
    fb.innerHTML = (isCorrect
        ? '<strong style="color:var(--accent)">✓ Bener!</strong> '
        : '<strong style="color:var(--red)">✗ Salah nih.</strong> ') + escapeHTML(explanation);
    fb.classList.add('visible');
    if (!isCorrect) fb.classList.add('wrong-fb');
}

// ─── Navigation ───────────────────────────────────────
$('next-btn').addEventListener('click', () => {
    if (State.currentQ < State.questions.length - 1) goToQuestion(State.currentQ + 1);
    else finishQuiz();
});
$('prev-btn').addEventListener('click', () => {
    if (State.currentQ > 0) goToQuestion(State.currentQ - 1);
});

function goToQuestion(idx) {
    const oldCard = $(`qcard-${State.currentQ}`);
    oldCard.classList.remove('active');
    oldCard.classList.add('exit-left');
    setTimeout(() => oldCard.classList.remove('exit-left'), 400);
    State.currentQ = idx;
    activateCard(idx);
    updateNav();
    updateSidebarProgress();
}
function activateCard(idx) { $(`qcard-${idx}`).classList.add('active'); }
function updateNav() {
    $('prev-btn').disabled = State.currentQ === 0;
    $('nav-counter').textContent = `${State.currentQ + 1} / ${State.questions.length}`;
    const isLast = State.currentQ === State.questions.length - 1;
    $('next-btn').textContent = isLast ? 'Finish ✓' : 'Next →';
}
function updateSidebarProgress() {
    const answered = State.answers.filter(a => a !== null).length;
    $('sidebar-progress').textContent = `${answered} / ${State.questions.length}`;
    $('sidebar-score').textContent = State.score;
}
function updateDots() {
    document.querySelectorAll('.p-dot').forEach((dot, i) => {
        dot.className = 'p-dot';
        if (i === State.currentQ) dot.classList.add('current');
        if (State.answers[i] === 'correct') dot.classList.add('correct');
        else if (State.answers[i] === 'wrong') dot.classList.add('wrong');
        else if (State.answers[i] !== null) dot.classList.add('answered');
    });
}

// ─── Finish Quiz ──────────────────────────────────────
function finishQuiz() {
    const unanswered = State.answers.filter(a => a === null).length;
    if (unanswered > 0 && !confirm(`Masih ada ${unanswered} soal yang belum dijawab. Finish quiz sekarang?`)) return;
    buildResultsUI();
    showScreen('results');
}

function buildResultsUI() {
    const total = State.questions.length;
    const correct = State.answers.filter(a => a === 'correct').length;
    const wrong = State.answers.filter(a => a === 'wrong').length;
    const pct = Math.round((correct / total) * 100);

    $('score-pct').textContent = pct + '%';
    $('stat-correct').textContent = correct;
    $('stat-wrong').textContent = wrong;
    $('stat-total').textContent = total;

    // Animate score ring
    const circle = $('score-ring-circle');
    setTimeout(() => {
        circle.style.transition = 'stroke-dashoffset 1.2s cubic-bezier(0.4, 0, 0.2, 1)';
        circle.style.strokeDashoffset = 314 - (pct / 100) * 314;
    }, 200);

    if (pct >= 90) { $('results-title').textContent = 'Gila, keren banget!_'; $('results-sub').textContent = 'Perfect! Kamu udah menguasai materi ini.'; }
    else if (pct >= 70) { $('results-title').textContent = 'Good job!_'; $('results-sub').textContent = 'Lumayan bagus! Review soal yang salah ya.'; }
    else if (pct >= 50) { $('results-title').textContent = 'Halfway there_'; $('results-sub').textContent = 'Setengah jalan nih. Keep studying!'; }
    else { $('results-title').textContent = 'Ayo semangat!_'; $('results-sub').textContent = 'Pelajari lagi materinya terus retry ya!'; }

    const reviewEl = $('results-review');
    reviewEl.innerHTML = '';
    State.questions.slice(0, 8).forEach((q, i) => {
        const status = State.answers[i];
        const isCorrect = status === 'correct';
        const isOpen = status === 'open';
        const item = document.createElement('div');
        item.className = `review-item ${isCorrect || isOpen ? 'correct-item' : status === 'wrong' ? 'wrong-item' : ''}`;
        item.innerHTML = `
      <p class="review-q">${escapeHTML(truncate(q.question, 120))}</p>
      <div class="review-a">
        <span class="review-tag">${isCorrect ? '✓' : isOpen ? '◯' : status === 'wrong' ? '✗' : '—'}</span>
        <span class="review-ans ${isCorrect ? 'correct' : isOpen ? '' : 'wrong'}">
          ${isOpen ? 'Essay (open)' : status === null ? 'Nggak dijawab' : isCorrect ? 'Bener!' : escapeHTML(q.explanation ? truncate(q.explanation, 80) : 'Salah')}
        </span>
      </div>`;
        reviewEl.appendChild(item);
    });
}

// ─── Result Buttons ───────────────────────────────────
$('retake-btn').addEventListener('click', () => {
    State.answers = new Array(State.questions.length).fill(null);
    State.score = 0;
    State.currentQ = 0;
    buildQuizUI();
    showScreen('quiz');
});
$('new-pdf-btn').addEventListener('click', resetApp);
$('restart-btn').addEventListener('click', resetApp);

function resetApp() {
    Object.assign(State, { pdfText: '', filename: '', questions: [], answers: [], score: 0, currentQ: 0 });
    pdfInput.value = '';
    $('upload-inner').style.display = 'flex';
    $('upload-progress').classList.remove('visible');
    $('progress-bar').style.width = '0%';
    $('generate-btn').disabled = true;
    $('generate-btn').querySelector('.cta-text').textContent = 'Generate Soal ✦';
    $('loading-log').innerHTML = '';
    $('score-ring-circle').style.strokeDashoffset = '314';
    showScreen('landing');
}

// ─── Utilities ────────────────────────────────────────
const delay = (ms) => new Promise(r => setTimeout(r, ms));

function shuffleArray(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function spreadSample(arr, n) {
    if (arr.length <= n) return arr;
    const step = arr.length / n;
    return Array.from({ length: n }, (_, i) => arr[Math.floor(i * step)]);
}

function similarity(a, b) {
    const la = a.slice(0, 60).toLowerCase(), lb = b.slice(0, 60).toLowerCase();
    const common = [...new Set(la.split(' '))].filter(w => lb.includes(w)).length;
    return common / Math.max(la.split(' ').length, lb.split(' ').length);
}

function truncate(str, max) {
    str = str.replace(/\n+/g, ' ').trim();
    return str.length <= max ? str : str.substring(0, max) + '…';
}

function capitalizeFirst(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function escapeHTML(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '<br>');
}

function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function showToast(msg) {
    const t = document.createElement('div');
    t.style.cssText = `
    position:fixed;bottom:32px;left:50%;transform:translateX(-50%);
    background:rgba(13,15,30,0.95);border:1px solid rgba(255,107,138,0.4);
    color:#FF6B8A;font-family:'Space Mono',monospace;font-size:0.78rem;
    padding:12px 24px;border-radius:12px;z-index:9999;
    backdrop-filter:blur(20px);animation:fadeInUp 0.3s ease;
    white-space:nowrap;`;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
}

// ─── Indonesian + Common Stopwords ────────────────────
const STOPWORDS_ID = new Set([
    // Indonesian
    'yang', 'dan', 'di', 'dengan', 'ini', 'itu', 'untuk', 'dari', 'tidak', 'adalah', 'akan', 'pada', 'dalam', 'juga',
    'telah', 'dapat', 'atau', 'oleh', 'karena', 'ada', 'lebih', 'sehingga', 'sebagai', 'tersebut', 'seperti',
    'serta', 'jika', 'maka', 'harus', 'bahwa', 'setelah', 'antara', 'setiap', 'saat', 'ketika', 'tetapi',
    'namun', 'sudah', 'belum', 'bisa', 'hanya', 'pula', 'agar', 'sama', 'selalu', 'sangat', 'bagi', 'para',
    'kepada', 'tentang', 'mereka', 'kita', 'kami', 'mereka', 'semua', 'tahun', 'bulan', 'hari', 'cara',
    'melalui', 'hasil', 'menjadi', 'memiliki', 'terdapat', 'digunakan', 'berbagai', 'beberapa', 'maupun',
    'sedang', 'sedangkan', 'sebuah', 'suatu', 'lain', 'dimana', 'hingga', 'antara', 'setiap', 'secara',
    'salah', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh',
    // English (still useful for multilingual PDFs)
    'that', 'this', 'with', 'from', 'they', 'them', 'their', 'there', 'these', 'those',
    'have', 'been', 'were', 'will', 'would', 'could', 'should', 'shall', 'must', 'might',
    'which', 'where', 'when', 'what', 'then', 'than', 'said', 'each', 'also', 'into',
    'over', 'about', 'after', 'before', 'while', 'because', 'through', 'between',
    'against', 'during', 'without', 'however', 'therefore', 'although', 'another',
    'according', 'following', 'including', 'example', 'section', 'chapter', 'page',
    'such', 'some', 'both', 'more', 'very', 'just', 'like', 'most', 'many', 'often',
    'other', 'first', 'second', 'third', 'every', 'same', 'even', 'used', 'figure',
    'table', 'note', 'definition', 'theorem', 'proof', 'given', 'show', 'find', 'let',
]);

// ─── Init ─────────────────────────────────────────────
loadBg();
showScreen('landing');
