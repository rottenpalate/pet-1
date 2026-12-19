// My Little Family — backend (bilingual: ko / en)
// State lives in a chat-scoped variable (no userId needed). Up to MAX_PETS pets per chat, each with its own care stats, bond and diary. The active chat is tracked via events.
// Right before generation, an interceptor injects the pet's situation into the prompt
// (so it shows up in the story) and occasionally triggers a small life event.
//
// Language: the chosen language is saved per chat in state.lang (ko | en). It controls the text
// injected into the prompt, the auto-generated diary lines, and error messages. Auto-generated
// diary entries are stored as structured data (k / a / who) and turned into text when they are
// read, so switching the language also switches the old auto-generated entries.
const STATE_KEY = 'mlc_pet_state';
const PROMPT_KEY = 'companion_pet';
const DEFAULT_LANG = 'ko';
const normLang = v => (v === 'ko' || v === 'en' ? v : null);

const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
const MAX_PETS = 2;
const CARE0 = () => ({ hunger: 70, hydration: 75, energy: 80, mood: 80, hygiene: 85, health: 100 });
const fresh = () => ({
  version: 2, pets: [],
  lastEventAt: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
});
const clamp = n => Math.max(0, Math.min(100, Number(n) || 0));
function normPet(p) {
  return {
    ...p,
    care: { ...CARE0(), ...(p.care || {}) },
    bond: { character: 0, user: 0, ...(p.bond || {}) },
    diary: Array.isArray(p.diary) ? p.diary.slice(-150) : []
  };
}
// Older saves (0.6.x and before) kept a single pet at the top level: { pet, care, bond, diary }.
// They are moved into pets[0] on read, so existing chats keep their pet, stats and diary.
function normalize(value) {
  const d = fresh();
  if (!value || typeof value !== 'object') return d;
  const { pet, care, bond, diary, likes, dislikes, ...rest } = value;
  let pets = Array.isArray(value.pets) ? value.pets : [];
  if (!pets.length && pet && typeof pet === 'object') pets = [{ ...pet, id: pet.id || 'p1', care, bond, diary }];
  pets = pets.filter(x => x && typeof x === 'object').slice(0, MAX_PETS)
    .map((x, i) => normPet({ ...x, id: x.id || 'p' + (i + 1) }));
  return { ...d, ...rest, version: 2, pets };
}
function ageDays(date) {
  const birth = new Date(date + 'T00:00:00');
  const now = new Date(today() + 'T00:00:00');
  return Number.isNaN(birth.getTime()) ? 0 : Math.max(0, Math.floor((now - birth) / 86400000));
}

// ── Species names (used for the prompt text; the UI has its own copy) ──
const SPECIES_NAMES = {
  cream_korat: { ko: '크림 코숏', en: 'Cream shorthair cat' },
  calico: { ko: '삼색 고양이', en: 'Calico cat' },
  gray_cat: { ko: '회색 고양이', en: 'Gray cat' },
  silver_tabby: { ko: '실버 태비', en: 'Silver tabby cat' },
  siamese: { ko: '샴', en: 'Siamese cat' },
  persian: { ko: '페르시안', en: 'Persian cat' },
  cheese_tabby: { ko: '치즈 태비', en: 'Orange tabby cat' },
  scottish_fold: { ko: '스코티시폴드', en: 'Scottish Fold cat' },
  poodle: { ko: '푸들', en: 'Poodle' },
  bichon: { ko: '비숑', en: 'Bichon Frise' },
  shiba: { ko: '시바', en: 'Shiba Inu' },
  golden: { ko: '골든 리트리버', en: 'Golden Retriever' },
  maltese: { ko: '말티즈', en: 'Maltese' },
  corgi: { ko: '웰시코기', en: 'Welsh Corgi' },
  dachshund: { ko: '닥스훈트', en: 'Dachshund' },
  white_dog: { ko: '흰색 소형견', en: 'Small white dog' },
  doberman_white: { ko: '도베르만(흰색)', en: 'Doberman (white)' },
  doberman_tan: { ko: '도베르만(탄)', en: 'Doberman (tan)' },
  beauceron: { ko: '보스롱', en: 'Beauceron' },
  guinea_brown: { ko: '기니피그(갈색)', en: 'Guinea pig (brown)' },
  guinea_calico: { ko: '기니피그(삼색)', en: 'Guinea pig (tricolor)' },
  chinchilla: { ko: '친칠라', en: 'Chinchilla' },
  gerbil: { ko: '저빌', en: 'Gerbil' },
  hamster: { ko: '햄스터', en: 'Hamster' },
  ferret: { ko: '페럿', en: 'Ferret' },
  hedgehog: { ko: '고슴도치', en: 'Hedgehog' },
  sugar_glider: { ko: '슈가글라이더', en: 'Sugar glider' },
  rabbit_white: { ko: '흰 토끼', en: 'White rabbit' },
  rabbit_brown: { ko: '갈색 토끼', en: 'Brown rabbit' },
  rabbit_spotted: { ko: '점박이 토끼', en: 'Spotted rabbit' },
  parrot: { ko: '앵무새', en: 'Parrot' },
  java_sparrow: { ko: '문조', en: 'Java sparrow' },
  otter: { ko: '수달', en: 'Otter' },
  // ids used by very old versions
  cat: { ko: '고양이', en: 'Cat' },
  dog: { ko: '강아지', en: 'Dog' },
  rabbit: { ko: '토끼', en: 'Rabbit' },
  guinea_pig: { ko: '기니피그', en: 'Guinea pig' },
  bird: { ko: '새', en: 'Bird' },
  other: { ko: '기타', en: 'Other' }
};
const speciesName = (p, lang) => (SPECIES_NAMES[p.species] && SPECIES_NAMES[p.species][lang]) || p.speciesLabel || p.species;

// ── Entry types / sex are stored as keys; older saves used Korean words ──
const TYPE_KEYS = ['daily', 'event', 'care', 'first', 'memory', 'health', 'growth'];
const LEGACY_TYPE = { '일상': 'daily', '이벤트': 'event', '돌봄': 'care', '첫 만남': 'first', '특별한 추억': 'memory', '건강': 'health', '성장': 'growth' };
const typeKey = t => (TYPE_KEYS.includes(t) ? t : LEGACY_TYPE[t] || 'daily');
const SEX_KEYS = ['unknown', 'female', 'male'];
const LEGACY_SEX = { '미상': 'unknown', '암컷': 'female', '수컷': 'male' };
const sexKey = v => (SEX_KEYS.includes(v) ? v : LEGACY_SEX[v] || 'unknown');
const LEGACY_PERSONALITY = '아직 알아가는 중';

// ── Care actions (numbers) ──
const CARE_ACTIONS = {
  feed:   { care: { hunger: 25, mood: 3 },            bond: 2 },
  water:  { care: { hydration: 30 },                  bond: 1 },
  walk:   { care: { mood: 12, energy: -8, hunger: -5 }, bond: 5 },
  play:   { care: { mood: 14, energy: -10 },          bond: 4 },
  cuddle: { care: { mood: 8 },                        bond: 4 },
  rest:   { care: { energy: 20, mood: 2 },            bond: 1 },
  clean:  { care: { hygiene: 20 },                    bond: 1 }
};

// ── Life events (the pet acts alone; never forces actions on the user/character) ──
const EVENTS = [
  { ko: '{n}이(가) 햇볕 드는 자리에서 늘어지게 낮잠을 잤다.', en: '{n} stretched out for a long nap in a sunny spot.', care: { energy: 7, mood: 2 } },
  { ko: '{n}이(가) 창밖의 참새를 한참 구경했다.', en: '{n} watched the sparrows outside the window for a good while.', care: { mood: 4 } },
  { ko: '{n}이(가) 몰래 간식 봉지를 노리다 들켰다.', en: '{n} was caught sneaking up on the snack bag.', care: { mood: 3, hygiene: -2 } },
  { ko: '{n}이(가) 빈 상자를 발견하고 쏙 들어가 앉았다.', en: '{n} found an empty box and hopped right in to sit.', care: { mood: 5 } },
  { ko: '{n}이(가) 발라당 누워 배를 보이며 뒹굴었다.', en: '{n} flopped onto their back, belly up, and rolled around.', care: { mood: 3 }, bond: 3 },
  { ko: '{n}이(가) 제 꼬리를 쫓아 빙글빙글 돌았다.', en: '{n} chased their own tail round and round.', care: { energy: -4, mood: 5 } },
  { ko: '{n}이(가) 좋아하는 장난감을 물어다 자랑했다.', en: '{n} carried over a favorite toy to show it off.', care: { mood: 5 }, bond: 3 },
  { ko: '{n}이(가) 조용히 그루밍하며 털을 골랐다.', en: '{n} quietly groomed and smoothed their fur.', care: { hygiene: 6 } },
  { ko: '{n}이(가) 폭신한 방석을 앞발로 꾹꾹 눌렀다.', en: '{n} kneaded a fluffy cushion with their front paws.', care: { mood: 4 } },
  { ko: '{n}이(가) 문 앞에서 기다리다 꾸벅 졸았다.', en: '{n} waited by the door and nodded off.', care: { energy: 3, mood: 1 } },
  { ko: '{n}이(가) 재채기를 하고 스스로 놀랐다.', en: '{n} sneezed and startled themselves.', care: { mood: 2 } },
  { ko: '{n}이(가) 물그릇을 엎을 뻔하다 멈칫했다.', en: '{n} almost tipped over the water bowl, then froze.', care: { mood: 2, hydration: -3 } },
  { ko: '{n}이(가) 이불 속으로 파고들어 자리를 잡았다.', en: '{n} burrowed under the blanket and settled in.', care: { energy: 5, mood: 3 } },
  { ko: '{n}이(가) 바스락 소리에 귀를 쫑긋 세웠다.', en: '{n} perked up their ears at a rustling sound.', care: { mood: 2 } }
];

// ── Language tables ──
const L10N = {
  ko: {
    stages: ['아기', '유년기', '성체', '노년기'],
    noPet: '이 대화방에는 아직 공동 반려동물이 등록되지 않았다.',
    defaultPersonality: '아직 알아가는 중',
    none: '없음',
    who: { user: '유저', character: '캐릭터' },
    injectHeader: n => (n > 1 ? '[우리의 작은 가족 — 이 대화방의 반려동물들]' : '[우리의 작은 가족 — 이 대화방의 반려동물]'),
    breakdown: 'My Little Family — 펫 상황',
    first: n => `${n}을(를) 가족으로 맞이했다. 함께 돌보기 시작했다.`,
    careSentence: (who, n, a) => `${who}가 ${n}에게 ${a}.`,
    care: {
      feed: '밥을 챙겨 주었다', water: '신선한 물을 갈아 주었다', walk: '함께 산책했다', play: '함께 놀아 주었다',
      cuddle: '부드럽게 쓰다듬고 교감했다', rest: '편히 쉴 수 있도록 도왔다', clean: '생활 공간과 위생을 정리했다'
    },
    summary: o => [
      `공동 반려동물: ${o.name} (${o.species}${o.breed ? ', ' + o.breed : ''})`,
      `생일: ${o.birth}, 나이: 약 ${o.days}일, 성장 단계: ${o.stage}, 성격: ${o.personality}`,
      `상태: 기분 ${o.mood}/100, 건강 ${o.health}/100, 에너지 ${o.energy}/100, 포만감 ${o.hunger}/100`,
      `유대감: 캐릭터 ${o.bondCharacter}/100, 유저 ${o.bondUser}/100`,
      `최근 기록: ${o.recent || '없음'}`,
    ].join('\n'),
    present: (names, count) => `${count > 1 ? '이 반려동물들(' + names + ')은(는)' : '이 반려동물 ' + names + '은(는)'} 지금 장면에 실제로 함께 있다. 상황이 맞으면 자연스럽게 등장시키거나 언급하고, 현재 상태·최근 일에 맞게 반응해도 좋다(캐릭터와 유저를 구분해 인식한다). 단, 억지로 끼워넣지 말고, 기록되지 않은 사건을 지어내지 말며, 유저의 행동·감정·대사는 대신 정하지 않는다.`,
    err: {
      hasPet: '이 대화방에는 이미 반려동물이 있습니다.',
      noSuchPet: '해당 반려동물을 찾을 수 없습니다.',
      maxPets: `한 대화방에는 반려동물을 최대 ${MAX_PETS}마리까지 등록할 수 있습니다.`,
      needNameSpecies: '이름과 동물 종류를 입력해 주세요.',
      needPet: '먼저 이 대화방의 반려동물을 등록해 주세요.',
      badCare: '알 수 없는 돌봄 행동입니다.',
      needNote: '기록할 내용을 입력해 주세요.',
      generic: '처리 중 오류가 발생했습니다.'
    }
  },
  en: {
    stages: ['Baby', 'Juvenile', 'Adult', 'Senior'],
    noPet: 'No shared pet has been registered in this chat yet.',
    defaultPersonality: 'still getting to know them',
    none: 'none',
    who: { user: 'The user', character: 'The character' },
    injectHeader: n => (n > 1 ? "[My Little Family — this chat's pets]" : "[My Little Family — this chat's pet]"),
    breakdown: 'My Little Family — Pet status',
    first: n => `Welcomed ${n} into the family and started taking care of them together.`,
    careSentence: (who, n, a) => `${who} ${a.replace('{n}', n)}.`,
    care: {
      feed: 'fed {n}', water: 'refilled {n}\u2019s fresh water', walk: 'took {n} for a walk', play: 'played with {n}',
      cuddle: 'gently petted {n} and bonded with them', rest: 'helped {n} get some rest', clean: 'tidied up {n}\u2019s living space and hygiene'
    },
    summary: o => [
      `Shared pet: ${o.name} (${o.species}${o.breed ? ', ' + o.breed : ''})`,
      `Birthday: ${o.birth}, age: about ${o.days} day${o.days === 1 ? '' : 's'}, life stage: ${o.stage}, personality: ${o.personality}`,
      `Status: mood ${o.mood}/100, health ${o.health}/100, energy ${o.energy}/100, fullness ${o.hunger}/100`,
      `Bond: character ${o.bondCharacter}/100, user ${o.bondUser}/100`,
      `Recent log: ${o.recent || 'none'}`,
    ].join('\n'),
    present: (names, count) => `${names} ${count > 1 ? 'are' : 'is'} physically present in the current scene. Work them in naturally or mention them when it fits, and react in line with their current state and recent events (the character and the user are recognized as different people). Don't force the pet in, don't invent events that aren't logged, and never decide the user's actions, feelings, or dialogue for them.`,
    err: {
      hasPet: 'This chat already has a pet.',
      noSuchPet: 'That pet could not be found.',
      maxPets: `A chat can have up to ${MAX_PETS} pets.`,
      needNameSpecies: 'Please enter a name and choose a type of animal.',
      needPet: 'Please register a pet for this chat first.',
      badCare: 'Unknown care action.',
      needNote: 'Please enter something to record.',
      generic: 'Something went wrong while processing.'
    }
  }
};

function stage(days, lang) { return L10N[lang].stages[days < 90 ? 0 : days < 365 ? 1 : days < 2555 ? 2 : 3]; }

// Diary entry -> text in the given language. Auto-generated entries carry k (kind), a (action/index), who.
function entryText(e, pet, lang) {
  const T = L10N[lang];
  const n = pet ? pet.name : '';
  try {
    if (e.k === 'first') return T.first(n);
    if (e.k === 'care' && T.care[e.a]) return T.careSentence(T.who[e.who === 'character' ? 'character' : 'user'], n, T.care[e.a]);
    if (e.k === 'event' && EVENTS[e.a]) return EVENTS[e.a][lang].replace('{n}', n);
  } catch (err) { /* fall through to the stored text */ }
  return e.text;
}
function petSummary(p, lang) {
  const T = L10N[lang];
  const days = ageDays(p.birthDate);
  const personality = (!p.personality || p.personality === LEGACY_PERSONALITY) ? T.defaultPersonality : p.personality;
  return T.summary({
    name: p.name, species: speciesName(p, lang), breed: p.breed, birth: p.birthDate, days, stage: stage(days, lang), personality,
    mood: p.care.mood, health: p.care.health, energy: p.care.energy, hunger: p.care.hunger,
    bondCharacter: p.bond.character, bondUser: p.bond.user,
    recent: p.diary.slice(-3).map(x => x.date + ' ' + entryText(x, p, lang)).join(' / ')
  });
}
function summary(s, lang) {
  const T = L10N[lang];
  if (!s.pets.length) return T.noPet;
  const names = s.pets.map(p => p.name).join(lang === 'ko' ? ', ' : ' & ');
  return s.pets.map(p => petSummary(p, lang)).join('\n\n') + '\n' + T.present(names, s.pets.length);
}
// What the UI receives: entry types as keys, auto-generated entries already in the current language.
function view(s) {
  const lang = s.lang || DEFAULT_LANG;
  return {
    ...s, lang: s.lang || null,
    pets: s.pets.map(p => ({ ...p, diary: p.diary.map(e => ({ ...e, type: typeKey(e.type), text: entryText(e, p, lang) })) }))
  };
}
function pushEntry(p, e) {
  p.diary.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), date: today(), ...e });
  p.diary = p.diary.slice(-150);
}
function logNote(p, text, type) { pushEntry(p, { type: typeKey(type), text: String(text).slice(0, 500) }); }
function logSystem(p, lang, type, extra) {
  const e = { type, text: '', ...extra };
  e.text = entryText(e, p, lang);
  pushEntry(p, e);
  return e.text;
}

function applyEvent(s, p, idx, lang) {
  const ev = EVENTS[idx];
  for (const [k, v] of Object.entries(ev.care || {})) p.care[k] = clamp(p.care[k] + v);
  if (ev.bond) { const who = Math.random() < 0.5 ? 'user' : 'character'; p.bond[who] = clamp(p.bond[who] + ev.bond); }
  const text = logSystem(p, lang, 'event', { k: 'event', a: idx });
  s.lastEventAt = Date.now();
  return text;
}
function maybeAutoEvent(s, lang) {
  if (!s.pets.length) return null;
  if (Date.now() - (s.lastEventAt || 0) < 9 * 60 * 1000) return null; // 9 min cooldown (shared by all pets in the chat)
  if (Math.random() > 0.28) return null;
  const p = s.pets[Math.floor(Math.random() * s.pets.length)];
  return applyEvent(s, p, Math.floor(Math.random() * EVENTS.length), lang);
}

// ── Active chat tracking ──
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
  try { await spindle.variables.chat.set(chatId, PROMPT_KEY, summary(s, s.lang || DEFAULT_LANG)); } catch (e) {}
}
function reply(msg, userId) { spindle.sendToFrontend(msg, userId && String(userId).length ? userId : undefined); }

// ── Story integration: inject the pet's situation as a system message right before generation ──
try {
  spindle.registerInterceptor(async (messages, context) => {
    try {
      const chatId = context && context.chatId;
      if (!chatId) return messages;
      const s = await loadStateByChat(chatId);
      if (!s.pets.length) return messages;
      const lang = s.lang || DEFAULT_LANG;
      const T = L10N[lang];
      const ev = maybeAutoEvent(s, lang);   // occasionally a small life event happens
      if (ev) { try { await save(chatId, s); } catch (e) {} }
      const injected = { role: 'system', content: T.injectHeader(s.pets.length) + '\n' + summary(s, lang) };
      return { messages: [injected, ...messages], breakdown: [{ messageIndex: 0, name: T.breakdown }] };
    } catch (e) { return messages; }
  }, 60);
} catch (e) { spindle.log && spindle.log.error && spindle.log.error('[My Little Family] interceptor registration failed: ' + e); }

spindle.onFrontendMessage(async (payload, userId) => {
  let lang = DEFAULT_LANG;
  try {
    if (!payload || typeof payload.type !== 'string') return;
    const wanted = normLang(payload.lang);       // language the UI is currently showing (if it told us)
    lang = wanted || DEFAULT_LANG;
    const chatId = await resolveChatId(payload, userId);
    if (!chatId) return reply({ type: 'state', requestId: payload.requestId, chatAvailable: false }, userId);
    const state = await loadStateByChat(chatId);
    lang = wanted || state.lang || DEFAULT_LANG;
    const T = L10N[lang];

    // Keep the chat's saved language in sync with what the person picked in the UI.
    let dirty = false;
    if (wanted && state.pets.length && state.lang !== wanted) { state.lang = wanted; dirty = true; }

    if (payload.type === 'load' || payload.type === 'setLang') {
      if (dirty) await save(chatId, state);
      return reply({ type: 'state', requestId: payload.requestId, chatAvailable: true, state: view(state) }, userId);
    }
    if (payload.type === 'create') {
      if (state.pets.length >= MAX_PETS) throw new Error(T.err.maxPets);
      const p = payload.pet || {};
      if (!String(p.name || '').trim() || !p.species) throw new Error(T.err.needNameSpecies);
      const species = String(p.species);
      state.lang = lang;
      const pet = {
        id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        name: String(p.name).trim().slice(0, 30), species,
        speciesLabel: (SPECIES_NAMES[species] && SPECIES_NAMES[species][lang]) || String(p.speciesLabel || species),
        breed: String(p.breed || '').slice(0, 60),
        sex: sexKey(p.sex), birthDate: p.birthDate || today(), adoptedAt: today(),
        personality: String(p.personality || '').trim().slice(0, 100),
        care: CARE0(), bond: { character: 0, user: 0 }, diary: []
      };
      logSystem(pet, lang, 'first', { k: 'first' });
      state.pets.push(pet);
    } else {
      if (!state.pets.length) throw new Error(T.err.needPet);
      const pet = state.pets.find(x => x.id === payload.petId) || state.pets[0];
      if (payload.type === 'care') {
        const a = CARE_ACTIONS[payload.action];
        if (!a) throw new Error(T.err.badCare);
        for (const [k, v] of Object.entries(a.care)) pet.care[k] = clamp(pet.care[k] + v);
        const actor = payload.actor === 'character' ? 'character' : 'user';
        pet.bond[actor] = clamp(pet.bond[actor] + a.bond);
        logSystem(pet, lang, 'care', { k: 'care', a: payload.action, who: actor });
      } else if (payload.type === 'diary') {
        const note = String(payload.text || '').trim();
        if (!note) throw new Error(T.err.needNote);
        logNote(pet, note, payload.category);
      } else if (payload.type === 'event') {
        applyEvent(state, pet, Math.floor(Math.random() * EVENTS.length), lang);
      } else if (payload.type === 'remove') {
        // Only an exact id match removes anything (never falls back to the first pet).
        const idx = state.pets.findIndex(x => x.id === payload.petId);
        if (idx < 0) throw new Error(T.err.noSuchPet);
        state.pets.splice(idx, 1);
      } else {
        return;
      }
    }

    await save(chatId, state);
    reply({ type: 'state', requestId: payload.requestId, chatAvailable: true, state: view(state) }, userId);
  } catch (err) {
    spindle.log.error('[My Little Family] ' + (err && err.stack ? err.stack : err));
    reply({ type: 'error', requestId: payload && payload.requestId, message: (err && err.message) || L10N[lang].err.generic }, userId);
  }
});

spindle.log.info('My Little Family backend ready (interceptor + life events, up to ' + MAX_PETS + ' pets, ko/en).');
