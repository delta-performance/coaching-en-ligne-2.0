function toast(msg, t='s', d=3000) {
  const el = document.createElement('div');
  el.className = 'toast-item ' + t;
  el.innerHTML = '<span>' + msg + '</span>';
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => { el.style.animation = 'tOut .3s ease forwards'; setTimeout(() => el.remove(), 300); }, d);
}
function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { const el = document.getElementById(id); if (el) el.classList.add('hidden'); }
document.addEventListener('keydown', e => { if(e.key==='Escape') document.querySelectorAll('.modal-bg').forEach(m => m.classList.add('hidden')); });
function h(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Lecture du fichier impossible.'));
    reader.onabort = () => reject(new Error('Lecture du fichier interrompue.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageToDataUrl(file, maxDimension = 720, maxBytes = 80 * 1024) {
  if (!file?.type?.startsWith('image/')) throw new Error('Le fichier sélectionné n’est pas une image.');

  let image;
  let cleanup = () => {};
  if (typeof createImageBitmap === 'function') {
    try {
      image = await createImageBitmap(file);
      cleanup = () => image.close?.();
    } catch (_) {}
  }
  if (!image) {
    const url = URL.createObjectURL(file);
    try {
      image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Image illisible.'));
        element.src = url;
      });
      cleanup = () => URL.revokeObjectURL(url);
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  const width = image.width || image.naturalWidth;
  const height = image.height || image.naturalHeight;
  if (!width || !height) {
    cleanup();
    throw new Error('Dimensions de l’image invalides.');
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) {
    cleanup();
    throw new Error('Compression d’image indisponible.');
  }

  let scale = Math.min(1, maxDimension / Math.max(width, height));
  let quality = 0.82;
  try {
    for (let attempt = 0; attempt < 12 && Math.min(width, height) * scale >= 180; attempt++) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
      if (!blob || blob.type !== 'image/webp') {
        throw new Error('Ce navigateur ne permet pas la compression WebP.');
      }
      if (blob.size <= maxBytes) return await readFileAsDataUrl(blob);
      if (quality > 0.48) quality = Math.max(0.45, quality - 0.1);
      else {
        scale *= 0.85;
        quality = 0.82;
      }
    }
    throw new Error('La photo dépasse encore 80 Ko après compression.');
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    cleanup();
  }
}

// Groupe les exercices en prenant en compte les supersets
// Un exercice avec superset=true signifie "je suis lié à l'exercice suivant"
function groupExercises(exs) {
  const groups = [];
  let i = 0;
  while (i < exs.length) {
    if (exs[i].superset === true && i + 1 < exs.length) {
      const startIdx = i;
      const items = [{ ex: exs[i], idx: i }];
      while (exs[i].superset === true && i + 1 < exs.length) {
        i++;
        items.push({ ex: exs[i], idx: i });
      }
      i++;
      groups.push({ type: 'superset', items, startIdx });
    } else {
      groups.push({ type: 'single', ex: exs[i], idx: i });
      i++;
    }
  }
  return groups;
}

function getMusculationActiveSessions(c) {
  if (c && typeof getAllEnergeticSessions === 'function') getAllEnergeticSessions(c);
  const sessions = c?.sessions || {};
  const isEnergetic = key => /^E\d+$/i.test(String(key)) || normalizeSessionData(sessions[key]).type === 'energetic';
  const arr = (Array.isArray(c?.sessions_active) ? c.sessions_active : []).filter(key => !isEnergetic(key));
  Object.keys(sessions).forEach(key => {
    if (!isEnergetic(key) && !arr.includes(key)) arr.push(key);
  });
  return arr.sort((a,b) => a.localeCompare(b, undefined, { numeric: true }));
}

function getActiveSessions(c) { return getMusculationActiveSessions(c); }

function getAllEnergeticSessions(c) {
  const sessions = c?.sessions || {};
  const arr = (Array.isArray(c?.energeticSessions_active) ? c.energeticSessions_active : []).filter(key => sessions[key]);
  const legacy = Object.entries(sessions)
    .filter(([key, session]) => !/^E\d+$/i.test(String(key)) && normalizeSessionData(session).type === 'energetic')
    .sort(([a], [b]) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  let next = arr.reduce((max, key) => Math.max(max, Number(String(key).match(/\d+/)?.[0] || 0)), 0) + 1;
  legacy.forEach(([oldKey, session]) => {
    let newKey;
    do { newKey = `E${next++}`; } while (sessions[newKey]);
    sessions[newKey] = session;
    delete sessions[oldKey];
    c.energeticSessionAliases ||= {};
    c.energeticSessionAliases[newKey] = oldKey;
    if (!arr.includes(newKey)) arr.push(newKey);
  });
  if (legacy.length) {
    c.sessions_active = (c.sessions_active || []).filter(key => !legacy.some(([oldKey]) => oldKey === key));
    c.energeticSessions_active = arr.slice();
    if (typeof saveHierarchy === 'function' && window.clientProgramHierarchy) {
      Promise.resolve(saveHierarchy()).catch(error => console.warn('Échec migration des séances énergétiques', error));
    }
  }
  Object.entries(sessions).forEach(([key, session]) => {
    if ((/^E\d+$/i.test(String(key)) || normalizeSessionData(session).type === 'energetic') && !arr.includes(key)) arr.push(key);
  });
  return arr.sort((a,b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
}

function getAllClientSessions(c) {
  return [...getMusculationActiveSessions(c), ...getAllEnergeticSessions(c)];
}

// Safe accessor for workoutData (guards against missing script)
function getWorkoutData() { return (typeof workoutData !== 'undefined') ? workoutData : {}; }
function getSessParamsSafe(c,t) { return typeof getSessParams === 'function' ? getSessParams(c,t) : {}; }

function normalizeSessionData(session) {
  if (!session || Array.isArray(session)) {
    return { type: 'physical', rest: '45s', tours: '3', mode: 'circuit', comment: '', exercises: Array.isArray(session) ? session : [], blocks: [], workoutFormat: 'standard', workoutConfig: {} };
  }
  const type = session.type === 'energetique' ? 'energetic' : (session.type || 'physical');
  return {
    type,
    rest: session.rest || '45s',
    tours: session.tours || '3',
    mode: session.mode || 'circuit',
    comment: session.comment || '',
    exercises: Array.isArray(session.exercises) ? session.exercises : [],
    blocks: Array.isArray(session.blocks) ? session.blocks : [],
    energetic: session.energetic || null,
    mental: session.mental || null,
    workoutFormat: session.workoutFormat || 'standard',
    workoutConfig: session.workoutConfig || {}
  };
}

function sessionTypeLabel(type) {
  return ({ physical: 'Physique', energetic: 'Énergétique', mental: 'Prépa mentale' })[type] || 'Physique';
}

function workoutFormatLabel(format) {
  return ({
    standard: 'Renforcement',
    'for-time': 'For time',
    amrap: 'AMRAP',
    emom: 'EMOM',
    tabata: 'Tabata',
    rft: 'Rounds for time',
    'for-load': 'For load'
  })[format] || 'Renforcement';
}

function parseEnergeticBlocks(raw) {
  return String(raw || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const [title = '', duration = '', instruction = ''] = line.split('|').map(x => x.trim());
    return { title, duration, instruction };
  });
}

function formatEnergeticBlocks(blocks) {
  return (Array.isArray(blocks) ? blocks : []).map(b => [b.title, b.duration, b.instruction].filter(Boolean).join(' | ')).join('\n');
}

function sessionTypeChanged(prefix) {
  const isMainEditor = prefix === 'ed';
  const typeElement = document.getElementById(isMainEditor ? 'ed-session-type' : 'bp-ed-session-type');
  const type = typeElement?.value || 'physical';
  const fields = document.getElementById(prefix + '-energetic-fields');
  if (fields) fields.style.display = type === 'energetic' ? 'block' : 'none';
  if (!isMainEditor) return;
  if (typeElement) typeElement.disabled = window._programDiscipline === 'energetique';
  if (typeof currentSessType !== 'undefined') currentSessType = type;
  const energetic = type === 'energetic' || type === 'energetique';
  const workspace = document.getElementById('sub-musculation');
  workspace?.classList.toggle('energetic-theme', window._programDiscipline === 'energetique');
  ['ed-circuit-global', 'ed-workout-format', 'ed-workout-format-fields', 'mode-circuit-btn', 'mode-classic-btn'].forEach(id => {
    const element = document.getElementById(id);
    if (element) (id === 'ed-workout-format' ? element.parentElement : element).style.display = energetic ? 'none' : '';
  });
}

const SESS_COLORS = ['#3b82f6','#10b981','#f97316','#8b5cf6','#ec4899','#14b8a6','#f59e0b','#6366f1'];
function getSessColor(sessKey, idx) {
  if (!isNaN(idx)) return SESS_COLORS[idx % SESS_COLORS.length];
  const keys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const i = keys.indexOf(String(sessKey).toUpperCase());
  return SESS_COLORS[(i >= 0 ? i : 0) % SESS_COLORS.length];
}

function isAdminUser() {
  return !!(currentUser && currentUser.isCoach && currentUser.role === 'admin');
}

function isCoachUser() {
  return !!(currentUser && currentUser.isCoach && currentUser.role === 'coach');
}

function canManageClient(client) {
  if (!client || !currentUser || !currentUser.isCoach) return false;
  if (isAdminUser()) return true;
  if (!isCoachUser()) return false;
  const managed = Array.isArray(currentUser.managedClientIds) ? currentUser.managedClientIds : [];
  return client.coachUid === currentUser.uid || managed.includes(client.id);
}

function getVisibleClients() {
  if (!Array.isArray(allClients)) return [];
  if (!currentUser || !currentUser.isCoach) return allClients;
  return allClients.filter(c => canManageClient(c));
}
