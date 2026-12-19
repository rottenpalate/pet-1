// My Little Family — backend (KO / EN bilingual support)
const STATE_KEY = 'mlc_pet_state';
const PROMPT_KEY = 'companion_pet';

const SPECIES_LABELS = {
  ko: {
    cream_korat: '크림 코숏', calico: '삼색 고양이', gray_cat: '회색 고양이', silver_tabby: '실버 태비',
    siamese: '샴', persian: '페르시안', cheese_tabby: '치즈 태비', scottish_fold: '스코티시폴드',
    poodle: '푸들', bichon: '비숑', shiba: '시바', golden: '골든 리트리버',
    maltese: '말티즈', corgi: '웰시코기', dachshund: '닥스훈트', white_dog: '흰색 소형견',
    guinea_brown: '기니피그(갈색)', guinea_calico: '기니피그(삼색)', chinchilla: '친칠라', gerbil: '저빌',
    hamster: '햄스터', ferret: '페럿', hedgehog: '고슴도치', sugar_glider: '슈가글라이더',
    rabbit_white: '흰 토끼', rabbit_brown: '갈색 토끼', rabbit_spotted: '점박이 토끼',
    parrot: '앵무새', java_sparrow: '문조', otter: '수달'
  },
  en: {
    cream_korat: 'Cream Korat', calico: 'Calico Cat', gray_cat: 'Gray Cat', silver_tabby: 'Silver Tabby',
    siamese: 'Siamese', persian: 'Persian', cheese_tabby: 'Orange Tabby', scottish_fold: 'Scottish Fold',
    poodle: 'Poodle', bichon: 'Bichon Frise', shiba: 'Shiba Inu', golden: 'Golden Retriever',
    maltese: 'Maltese', corgi: 'Welsh Corgi', dachshund: 'Dachshund', white_dog: 'Small White Dog',
    guinea_brown: 'Guinea Pig (Brown)', guinea_calico: 'Guinea Pig (Calico)', chinchilla: 'Chinchilla', gerbil: 'Gerbil',
    hamster: 'Hamster', ferret: 'Ferret', hedgehog: 'Hedgehog', sugar_glider: 'Sugar Glider',
    rabbit_white: 'White Rabbit', rabbit_brown: 'Brown Rabbit', rabbit_spotted: 'Spotted Rabbit',
    parrot: 'Parrot', java_sparrow: 'Java Sparrow', otter: 'Otter'
  }
};

const normLang = l => (l === 'en' ? 'en' : 'ko');
const speciesLabel = (species, fallback, lang) =>
  (SPECIES_LABELS[lang] && SPECIES_LABELS[lang][species]) || fallback || species;

const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};

const fresh = (lang = 'ko') => ({
  version: 1,
  lang: normLang(lang),
  pet: null,
  care: { hunger: 70, hydration: 75, energy: 80, mood: 80, hygiene: 85, health: 100 },
  bond: { character: 0, user: 0 },
  diary: [],
  likes: [],
  dislikes: [],
  lastEventAt: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
});

const clamp = n => Math.max(0, Math.min(100, Number(n) || 0));

function normalize(value) {
  const d = fresh();
  if (!value || typeof value !== 'object') return d;
  return {
    ...d,
    ...value,
    lang: normLang(value.lang),
    care: { ...d.care, ...(value.care || {}) },
    bond: { ...d.bond, ...(value.bond || {}) },
    diary: Array.isArray(value.diary) ? value.diary.slice(-150) : [],
    likes: Array.isArray(value.likes) ? value.likes : [],
    dislikes: Array.isArray(value.dislikes) ? value.dislikes : []
  };
}

function ageDays(date) {
  const birth = new Date(date + 'T00:00:00');
  const now = new Date(today() + 'T00:00:00');
  return Number.isNaN(birth.getTime()) ? 0 : Math.max(0, Math.floor((now - birth) / 86400000));
}

function stage(days, lang) {
  if (lang === 'en') {
    return days < 90 ? 'Baby' : days < 365 ? 'Young' : days < 2555 ? 'Adult' : 'Senior';
  }
  return days < 90 ? '아기' : days < 365 ? '유년기' : days < 2555 ? '성체' : '노년기';
}

function summary(s) {
  const lang = normLang(s.lang);
  if (!s.pet) {
    return lang === 'en'
      ? 'No shared pet has been registered in this chat yet.'
      : '이 대화방에는 아직 공동 반려동물이 등록되지 않았다.';
  }
  const p = s.pet;
  const days = ageDays(p.birthDate);
  const sp = speciesLabel(p.species, p.speciesLabel, lang);

  if (lang === 'en') {
    return [
      `Shared Pet: ${p.name} (${sp}${p.breed ? ', ' + p.breed : ''})`,
      `Birthday: ${p.birthDate}, Age: ~${days} days, Life Stage: ${stage(days, lang)}, Personality: ${p.personality || 'Not set'}`,
      `Condition: Mood ${s.care.mood}/100, Health ${s.care.health}/100, Energy ${s.care.energy}/100, Fullness ${s.care.hunger}/100`,
      `Bond: Character ${s.bond.character}/100, User ${s.bond.user}/100`,
      `Recent Log: ${s.diary.slice(-3).map(x => x.date + ' ' + x.text).join(' / ') || 'None'}`,
      `This pet, ${p.name}, is physically present in the scene. Feel free to naturally include or mention them when fitting, and let them react according to their current condition and recent events (they recognize the character and the user separately). Do not force them into every reply, do not invent unrecorded events, and never dictate the user's actions, feelings, or dialogue.`
    ].join('\n');
  }

  return [
    `공동 반려동물: ${p.name} (${sp}${p.breed ? ', ' + p.breed : ''})`,
    `생일: ${p.birthDate}, 나이: 약 ${days}일, 성장 단계: ${stage(days, lang)}, 성격: ${p.personality || '미설정'}`,
    `상태: 기분 ${s.care.mood}/100, 건강 ${s.care.health}/100, 에너지 ${s.care.energy}/100, 포만감 ${s.care.hunger}/100`,
    `유대감: 캐릭터 ${s.bond.character}/100, 유저 ${s.bond.user}/100`,
    `최근 기록: ${s.diary.slice(-3).map(x => x.date + ' ' + x.text).join(' / ') || '없음'}`,
    `이 반려동물 ${p.name}은(는) 지금 장면에 실제로 함께 있다. 상황이 맞으면 자연스럽게 등장시키거나 언급하고, 현재 상태·최근 일에 맞게 반응해도 좋다(캐릭터와 유저를 구분해 인식한다). 단, 억지로 끼워넣지 말고, 기록되지 않은 사건을 지어내지 말며, 유저의 행동·감정·대사는 대신 정하지 않는다.`
  ].join('\n');
}

function log(s, text, type) {
  const fallbackType = normLang(s.lang) === 'en' ? 'Daily' : '일상';
  s.diary.push({
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    date: today(),
    type: type || fallbackType,
    text: String(text).slice(0, 500)
  });
  s.diary = s.diary.slice(-150);
}

// ── Life Events (pet-only actions, never forcing user/character actions) ──
const EVENTS = [
  { ko: '{n}이(가) 햇볕 드는 자리에서 늘어지게 낮잠을 잤다.', en: '{n} stretched out and took a long nap in a sunny spot.', care: { energy: 7, mood: 2 } },
  { ko: '{n}이(가) 창밖의 참새를 한참 구경했다.', en: '{n} spent a long time watching sparrows outside the window.', care: { mood: 4 } },
  { ko: '{n}이(가) 몰래 간식 봉지를 노리다 들켰다.', en: '{n} got caught trying to sneak into the treat bag.', care: { mood: 3, hygiene: -2 } },
  { ko: '{n}이(가) 빈 상자를 발견하고 쏙 들어가 앉았다.', en: '{n} found an empty box and hopped right inside.', care: { mood: 5 } },
  { ko: '{n}이(가) 발라당 누워 배를 보이며 뒹굴었다.', en: '{n} flopped over and rolled around showing their belly.', care: { mood: 3 }, bond: 3 },
  { ko: '{n}이(가) 제 꼬리를 쫓아 빙글빙글 돌았다.', en: '{n} spun in circles chasing their own tail.', care: { energy: -4, mood: 5 } },
  { ko: '{n}이(가) 좋아하는 장난감을 물어다 자랑했다.', en: '{n} brought over their favorite toy to show it off.', care: { mood: 5 }, bond: 3 },
  { ko: '{n}이(가) 조용히 그루밍하며 털을 골랐다.', en: '{n} quietly groomed and tidied up their coat.', care: { hygiene: 6 } },
  { ko: '{n}이(가) 폭신한 방석을 앞발로 꾹꾹 눌렀다.', en: '{n} kneaded a fluffy cushion with their front paws.', care: { mood: 4 } },
  { ko: '{n}이(가) 문 앞에서 기다리다 꾸벅 졸았다.', en: '{n} nodded off while waiting by the door.', care: { energy: 3, mood: 1 } },
  { ko: '{n}이(가) 재채기를 하고 스스로 놀랐다.', en: '{n} sneezed and startled themselves.', care: { mood: 2 } },
  { ko: '{n}이(가) 물그릇을 엎을 뻔하다 멈칫했다.', en: '{n} nearly tipped over the water bowl before freezing in place.', care: { mood: 2, hydration: -3 } },
  { ko: '{n}이(가) 이불 속으로 파고들어 자리를 잡았다.', en: '{n} burrowed under the blanket and got cozy.', care: { energy: 5, mood: 3 } },
  { ko: '{n}이(가) 바스락 소리에 귀를 쫑긋 세웠다.', en: '{n} perked up their ears at a rustling sound.', care: { mood: 2 } }
];

function applyEvent(s, ev) {
  const lang = normLang(s.lang);
  for (const [k, v] of Object.entries(ev.care || {})) s.care[k] = clamp(s.care[k] + v);
  if (ev.bond) {
    const who = Math.random() < 0.5 ? 'user' : 'character';
    s.bond[who] = clamp(s.bond[who] + ev.bond);
  }
  const tpl = ev[lang] || ev.ko;
  const text = tpl.replace('{n}', s.pet.name);
  log(s, text, lang === 'en' ? 'Event' : '이벤트');
  s.lastEventAt = Date.now();
  return text;
}

function maybeAutoEvent(s) {
  if (!s.pet) return null;
  if (Date.now() - (s.lastEventAt || 0) < 9 * 60 * 1000) return null; // 9-min cooldown
  if (Math.random() > 0.28) return null;
  return applyEvent(s, EVENTS[Math.floor(Math.random() * EVENTS.length)]);
}

// ── Active Chat Tracking ──
let lastChatId = null;
function track(p) { if (p && typeof p.chatId === 'string' && p.chatId) lastChatId = p.chatId; }
for (const ev of ['CHAT_SWITCHED', 'CHAT_CHANGED', 'MESSAGE_SENT', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED']) {
  try { spindle.on(ev, track); } catch (e) {}
}

async function resolveChatId(payload, userId) {
  if (payload && typeof payload.chatId === 'string' && payload.chatId) return payload.chatId;
  if (lastChatId) return lastChatId;
  try { const c = await spindle.chats.getActive(userId); if (c && c.id) return (lastChatId = c.id); } catch (e) {}
  try { const c = await spindle.chats.getActive(); if (c && c.id) return (lastChatId = c.id); } catch (e) {}
  return null;
}

async function loadStateByChat(chatId) {
  let raw = null;
  try { raw = await spindle.variables.chat.get(chatId, STATE_KEY); } catch (e) { raw = null; }
  try { return raw ? normalize(JSON.parse(raw)) : fresh(); } catch (e) { return fresh(); }
}

async function save(chatId, s) {
  s.updatedAt = new Date().toISOString();
  await spindle.variables.chat.set(chatId, STATE_KEY, JSON.stringify(s));
  try { await spindle.variables.chat.set(chatId, PROMPT_KEY, summary(s)); } catch (e) {}
}

function reply(msg, userId) {
  spindle.sendToFrontend(msg, userId && String(userId).length ? userId : undefined);
}

// ── Narrative Injection Interceptor ──
try {
  spindle.registerInterceptor(async (messages, context) => {
    try {
      const chatId = context && context.chatId;
      if (!chatId) return messages;
      const s = await loadStateByChat(chatId);
      if (!s.pet) return messages;
      const ev = maybeAutoEvent(s);
      if (ev) { try { await save(chatId, s); } catch (e) {} }
      const lang = normLang(s.lang);
      const header = lang === 'en'
        ? '[My Little Family — Shared Pet in This Chat]\n'
        : '[우리의 작은 가족 — 이 대화방의 반려동물]\n';
      const breakdownName = lang === 'en'
        ? 'My Little Family — Pet Status'
        : 'My Little Family — 펫 상황';
      const injected = { role: 'system', content: header + summary(s) };
      return { messages: [injected, ...messages], breakdown: [{ messageIndex: 0, name: breakdownName }] };
    } catch (e) { return messages; }
  }, 60);
} catch (e) {
  spindle.log && spindle.log.error && spindle.log.error('[My Little Family] interceptor registration failed: ' + e);
}

const CARE_ACTIONS = {
  feed:   { ko: '밥을 챙겨 주었다',          en: 'fed {n}',                               care: { hunger: 25, mood: 3 },            bond: 2 },
  water:  { ko: '신선한 물을 갈아 주었다',     en: 'refilled {n}\'s water with fresh water', care: { hydration: 30 },                 bond: 1 },
  walk:   { ko: '함께 산책했다',             en: 'went for a walk with {n}',               care: { mood: 12, energy: -8, hunger: -5 }, bond: 5 },
  play:   { ko: '함께 놀아 주었다',          en: 'played with {n}',                        care: { mood: 14, energy: -10 },          bond: 4 },
  cuddle: { ko: '부드럽게 쓰다듬고 교감했다',   en: 'gently petted and cuddled {n}',          care: { mood: 8 },                       bond: 4 },
  rest:   { ko: '편히 쉴 수 있도록 도왔다',     en: 'helped {n} get some rest',              care: { energy: 20, mood: 2 },            bond: 1 },
  clean:  { ko: '생활 공간과 위생을 정리했다',   en: 'groomed {n} and tidied up their space', care: { hygiene: 20 },                   bond: 1 }
};

const ERRORS = {
  ko: {
    alreadyExists: '이 대화방에는 이미 반려동물이 있습니다.',
    missingFields: '이름과 동물 종류를 입력해 주세요.',
    noPet: '먼저 이 대화방의 반려동물을 등록해 주세요.',
    unknownCare: '알 수 없는 돌봄 행동입니다.',
    emptyDiary: '기록할 내용을 입력해 주세요.',
    generic: '처리 중 오류가 발생했습니다.'
  },
  en: {
    alreadyExists: 'This chat already has a registered pet.',
    missingFields: 'Please enter a name and choose a species.',
    noPet: 'Please register a pet for this chat first.',
    unknownCare: 'Unknown care action.',
    emptyDiary: 'Please enter something to record.',
    generic: 'An error occurred while processing your request.'
  }
};

spindle.onFrontendMessage(async (payload, userId) => {
  const reqLang = payload && (payload.lang === 'en' || payload.lang === 'ko') ? payload.lang : null;
  try {
    if (!payload || typeof payload.type !== 'string') return;
    const chatId = await resolveChatId(payload, userId);
    if (!chatId) return reply({ type: 'state', requestId: payload.requestId, chatAvailable: false }, userId);
    const state = await loadStateByChat(chatId);

    const langChanged = reqLang && reqLang !== state.lang;
    if (reqLang) state.lang = reqLang;
    const lang = normLang(state.lang);
    const errText = ERRORS[lang];

    if (payload.type === 'load') {
      if (langChanged) await save(chatId, state);
      return reply({ type: 'state', requestId: payload.requestId, chatAvailable: true, state }, userId);
    }
    if (payload.type === 'set_lang') {
      await save(chatId, state);
      return reply({ type: 'state', requestId: payload.requestId, chatAvailable: true, state }, userId);
    }
    if (payload.type === 'create') {
      if (state.pet) throw new Error(errText.alreadyExists);
      const p = payload.pet || {};
      if (!String(p.name || '').trim() || !p.species) throw new Error(errText.missingFields);
      state.pet = {
        name: String(p.name).trim().slice(0, 30),
        species: String(p.species),
        speciesLabel: speciesLabel(String(p.species), p.speciesLabel, lang),
        breed: String(p.breed || '').slice(0, 60),
        sex: String(p.sex || (lang === 'en' ? 'Unknown' : '미상')),
        birthDate: p.birthDate || today(),
        adoptedAt: today(),
        personality: String(p.personality || (lang === 'en' ? 'Still getting to know them' : '아직 알아가는 중')).slice(0, 100)
      };
      const welcomeText = lang === 'en'
        ? `Welcomed ${state.pet.name} into the family and started caring for them together.`
        : `${state.pet.name}을(를) 가족으로 맞이했다. 함께 돌보기 시작했다.`;
      log(state, welcomeText, lang === 'en' ? 'First Meeting' : '첫 만남');
    } else {
      if (!state.pet) throw new Error(errText.noPet);
      if (payload.type === 'care') {
        const a = CARE_ACTIONS[payload.action];
        if (!a) throw new Error(errText.unknownCare);
        for (const [k, v] of Object.entries(a.care)) state.care[k] = clamp(state.care[k] + v);
        const actor = payload.actor === 'character' ? 'character' : 'user';
        state.bond[actor] = clamp(state.bond[actor] + a.bond);
        const careText = lang === 'en'
          ? `${actor === 'character' ? 'Character' : 'User'} ${a.en.replace('{n}', state.pet.name)}.`
          : `${actor === 'character' ? '캐릭터' : '유저'}가 ${state.pet.name}에게 ${a.ko}.`;
        log(state, careText, lang === 'en' ? 'Care' : '돌봄');
      } else if (payload.type === 'diary') {
        const note = String(payload.text || '').trim();
        if (!note) throw new Error(errText.emptyDiary);
        log(state, note, String(payload.category || (lang === 'en' ? 'Daily' : '일상')).slice(0, 30));
      } else if (payload.type === 'event') {
        applyEvent(state, EVENTS[Math.floor(Math.random() * EVENTS.length)]);
      } else {
        return;
      }
    }

    await save(chatId, state);
    reply({ type: 'state', requestId: payload.requestId, chatAvailable: true, state }, userId);
  } catch (err) {
    spindle.log.error('[My Little Family] ' + (err && err.stack ? err.stack : err));
    const fallbackErr = ERRORS[normLang(reqLang || 'ko')].generic;
    reply({ type: 'error', requestId: payload && payload.requestId, message: (err && err.message) || fallbackErr }, userId);
  }
});

spindle.log.info('My Little Family backend ready (bilingual KO/EN + interceptor + life events).');
