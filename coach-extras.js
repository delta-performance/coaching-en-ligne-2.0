// ── CLIENT TABS ───────────────────────────────────────
function switchClientTab(tab) {
  ['programme','documents','tracking','nutrition'].forEach(t => {
    const panel = document.getElementById('client-tab-'+t);
    const btn = document.getElementById('ctab-'+t);
    if (!panel || !btn) return;
    if (t === tab) { 
      panel.classList.remove('hidden'); 
      btn.className = 'sub-tab-pill on'; 
    } else { 
      panel.classList.add('hidden'); 
      btn.className = 'sub-tab-pill off'; 
    }
  });
  if (tab === 'documents' && typeof renderClientDocuments === 'function') renderClientDocuments();
  if (tab === 'tracking' && typeof renderClientTracking === 'function') renderClientTracking();
  if (tab === 'nutrition' && typeof renderClientNutrition === 'function') renderClientNutrition();
}

// ── THEME TOGGLE ─────────────────────────────────────

function openDocument(e, url, type) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  if (!url) return;
  if (url.startsWith('data:')) {
    // base64 dataURL → Blob pour que le navigateur l'ouvre correctement
    const mime = url.split(';')[0].split(':')[1] || 'application/octet-stream';
    const b64 = url.split(',')[1];
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: mime });
    const blobUrl = URL.createObjectURL(blob);
    window.open(blobUrl, '_blank');
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
  } else {
    window.open(url, '_blank');
  }
}

(function initTheme() {
  // Toujours utiliser la préférence du navigateur au chargement
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (prefersDark) {
    document.documentElement.classList.remove('light-mode');
    document.documentElement.classList.add('dark-forced');
  } else {
    document.documentElement.classList.add('light-mode');
    document.documentElement.classList.remove('dark-forced');
  }
  _updateThemeBtn();
  
  // Écouter les changements de préférence système en temps réel
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (e.matches) {
      document.documentElement.classList.remove('light-mode');
      document.documentElement.classList.add('dark-forced');
    } else {
      document.documentElement.classList.add('light-mode');
      document.documentElement.classList.remove('dark-forced');
    }
    _updateThemeBtn();
  });
})();

function toggleTheme() {
  const isLight = document.documentElement.classList.contains('light-mode');
  if (isLight) {
    document.documentElement.classList.remove('light-mode');
    document.documentElement.classList.add('dark-forced');
  } else {
    document.documentElement.classList.add('light-mode');
    document.documentElement.classList.remove('dark-forced');
  }
  _updateThemeBtn();
  // Plus de sauvegarde dans localStorage - le toggle est temporaire
}

function _updateThemeBtn() {
  const btn = document.getElementById('btn-theme'); if (!btn) return;
  const isLight = document.documentElement.classList.contains('light-mode');
  btn.innerText = isLight ? '🌙' : '☀️';
  btn.title = isLight ? 'Passer en mode nuit' : 'Passer en mode jour';
}

// ── PDF GENERATION ───────────────────────────────────

function openPDFModal() { openModal('modal-pdf'); }

function generatePDF(scope) {
  closeModal('modal-pdf');
  
  // Obtenir le microcycle sélectionné depuis la hiérarchie ou l'éditeur
  let selectedMicro = null;
  let selectedMacroId = null;
  let selectedMesoId = null;
  
  if (typeof getMicroById === 'function' && window._hierarchy) {
    const { currentMacro, currentMeso, currentMicro } = window._hierarchy;
    if (currentMacro && currentMeso && currentMicro) {
      selectedMicro = getMicroById(currentMacro, currentMeso, currentMicro);
      selectedMacroId = currentMacro;
      selectedMesoId = currentMeso;
    }
  }
  
  // Fallback sur l'ancienne méthode si pas de hiérarchie
  if (!selectedMicro) {
    const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
    const cycleId = typeof getEdCycleId === 'function' ? getEdCycleId() : (allMicros[0]?.id);
    selectedMicro = allMicros.find(x => x.id === cycleId);
    selectedMacroId = selectedMicro?.macroId;
    selectedMesoId = selectedMicro?.mesoId;
  }
  
  if (!selectedMicro) { toast('Aucun microcycle sélectionné','w'); return; }
  
  const clientName = currentClient ? (currentClient.name||currentClient.code) : 'Client';
  let html = _pdfBase(clientName);

  if (scope === 'session') {
    const sessType = typeof getEdSess === 'function' ? getEdSess() : 'A';
    html += _pdfCycleSection(selectedMicro, [sessType], clientName, selectedMacroId, selectedMesoId);
  } else if (scope === 'cycle') {
    html += _pdfCycleSection(selectedMicro, getAllClientSessions(selectedMicro), clientName, selectedMacroId, selectedMesoId);
  } else {
    // Tous les microcycles
    const allMicros = typeof getAllMicros === 'function' ? getAllMicros() : clientProgram;
    if (!allMicros || !allMicros.length) { toast('Aucun programme chargé','w'); return; }
    allMicros.forEach(micro => {
      html += _pdfCycleSection(micro, getAllClientSessions(micro), clientName, micro.macroId, micro.mesoId);
    });
  }

  html += `</body></html>`;
  const win = window.open('','_blank','width=900,height=700');
  if (!win) { toast('Autorisez les popups pour générer le PDF','w'); return; }
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 600);
}

function _pdfBase(clientName) {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<title>DELTA Performance – ${clientName}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,400;0,700;0,900;1,400;1,700;1,900&family=Barlow:wght@300;400;500&display=swap');
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Barlow',sans-serif;color:#0f172a;background:white;font-size:10pt}
  h1{font-family:'Barlow Condensed',sans-serif;font-weight:900;font-style:italic;font-size:28pt;text-transform:uppercase;color:#c8102e;letter-spacing:-.02em}
  h2{font-family:'Barlow Condensed',sans-serif;font-weight:900;font-style:italic;font-size:18pt;text-transform:uppercase;color:#0f172a;margin-bottom:4pt}
  h3{font-family:'Barlow Condensed',sans-serif;font-weight:900;font-style:italic;font-size:14pt;text-transform:uppercase;color:#3b82f6;margin-bottom:4pt}
  .header{border-bottom:3pt solid #c8102e;padding-bottom:8pt;margin-bottom:16pt;display:flex;justify-content:space-between;align-items:flex-end}
  .gold{color:#d08000}
  .cycle-block{margin-bottom:24pt;page-break-inside:avoid}
  .cycle-header{background:#0f172a;color:white;padding:6pt 10pt;border-radius:4pt;margin-bottom:8pt;display:flex;align-items:center;gap:10pt}
  .sess-block{margin-bottom:14pt;border:1pt solid #e2e8f0;border-radius:4pt;overflow:hidden;page-break-inside:avoid}
  .sess-header{padding:5pt 10pt;color:white;font-family:'Barlow Condensed',sans-serif;font-weight:900;font-style:italic;font-size:12pt;display:flex;justify-content:space-between;align-items:center}
  .sess-A{background:#1e3a8a} .sess-B{background:#064e3b} .sess-C{background:#7c2d12} .sess-D{background:#4c1d95}
  .sess-default{background:#334155}
  table{width:100%;border-collapse:collapse;font-size:9pt}
  th{background:#f8fafc;padding:4pt 6pt;text-align:left;font-family:'Barlow Condensed',sans-serif;font-size:8pt;font-weight:900;text-transform:uppercase;letter-spacing:.05em;color:#64748b;border-bottom:1pt solid #e2e8f0}
  td{padding:5pt 6pt;border-bottom:1pt solid #f1f5f9;vertical-align:top}
  tr:last-child td{border-bottom:none}
  .badge{display:inline-block;padding:1pt 4pt;border-radius:2pt;font-family:'Barlow Condensed',sans-serif;font-size:7pt;font-weight:900}
  .badge-gold{background:#fef3c7;color:#92400e}
  .superset-label{font-family:'Barlow Condensed',sans-serif;font-size:7pt;font-weight:900;color:#d08000;padding:2pt 6pt;background:#fef9e7}
  @media print{@page{margin:1.2cm;size:A4} body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body>
<div class="header">
  <div>
    <h1>DELTA <span class="gold">Performance</span></h1>
    <div style="font-family:'Barlow Condensed',sans-serif;font-size:9pt;color:#64748b;text-transform:uppercase;letter-spacing:.2em">Programme d'entraînement</div>
  </div>
  <div style="text-align:right;font-family:'Barlow Condensed',sans-serif">
    <div style="font-size:14pt;font-weight:900;font-style:italic">${h(currentClient?.name||'')}</div>
    <div style="font-size:8pt;color:#64748b">${new Date().toLocaleDateString('fr-FR',{day:'2-digit',month:'long',year:'numeric'})}</div>
  </div>
</div>`;
}

function _pdfCycleSection(cycle, sessions, clientName, macroId, mesoId) {
  const sp = typeof getSessParams === 'function' ? getSessParams : () => ({mode:'circuit',rest:'45s',tours:'3'});
  const gex = typeof getSessEx === 'function' ? getSessEx : () => [];
  
  // Construire le titre avec la hiérarchie si disponible
  let cycleTitle = `CYCLE ${cycle.id}`;
  let cycleSubtitle = h(cycle.focus || '');
  if (macroId && mesoId) {
    cycleTitle = `M${macroId}-MÉ${mesoId} • CYCLE ${cycle.id}`;
  }
  
  let html = `<div class="cycle-block">
    <div class="cycle-header">
      <h2 style="color:white;margin:0">${cycleTitle}</h2>
      <span style="font-family:'Barlow Condensed',sans-serif;font-size:11pt;color:rgba(255,255,255,.7)">${cycleSubtitle}</span>
    </div>`;
  sessions.forEach(t => {
    const params = sp(cycle, t);
    const exs = gex(cycle, t);
    const sessColors = {A:'sess-A',B:'sess-B',C:'sess-C',D:'sess-D'};
    const cls = sessColors[t] || 'sess-default';
    html += `<div class="sess-block">
      <div class="sess-header ${cls}">
        <span>SÉANCE ${t}</span>
        <span style="font-size:9pt;opacity:.8">${params.mode==='classic'?'Mode classique':'Circuit • '+params.tours+' tours • Récup '+params.rest}</span>
      </div>
      ${exs.length ? `<table>
        <thead><tr>
          <th>#</th><th>Exercice</th>
          ${params.mode==='classic'?'<th>Séries</th><th>Reps</th><th>Tempo</th><th>Récup série</th><th>RPE cible</th>':'<th>Volume/Tempo</th>'}
          <th>Notes</th>
        </tr></thead>
        <tbody>` + _pdfExRows(exs, params) + `</tbody></table>` : `<div style="padding:8pt;color:#94a3b8;font-style:italic;font-size:9pt">Séance vide</div>`}
    </div>`;
  });
  html += `</div>`;
  return html;
}

function _pdfExRows(exs, params) {
  let rows = '';
  
  // Utiliser la même logique que groupExercises pour regrouper les supersets
  const groups = [];
  let i = 0;
  while (i < exs.length) {
    if (exs[i].superset === true && i + 1 < exs.length) {
      const items = [];
      while (exs[i].superset === true && i + 1 < exs.length) {
        items.push(exs[i]);
        i++;
      }
      items.push(exs[i]); // Dernier exercice du superset (qui n'a pas superset=true)
      i++;
      groups.push({ type: 'superset', items });
    } else {
      groups.push({ type: 'single', ex: exs[i] });
      i++;
    }
  }
  
  // Générer le HTML pour chaque groupe
  let globalNum = 1;
  groups.forEach((group) => {
    if (group.type === 'superset') {
      // Superset : créer un cadre avec double flèche
      rows += `<tr>
        <td colspan="8" style="padding:0;border:none">
          <div style="border:2pt solid #d08000;border-radius:4pt;margin:4pt 0;background:#fef9e7;page-break-inside:avoid">
            <div style="background:#d08000;color:white;padding:2pt 6pt;font-family:'Barlow Condensed',sans-serif;font-size:7pt;font-weight:900;text-transform:uppercase;letter-spacing:.05em">
              ⇄ SUPERSET
            </div>
            <table style="width:100%;margin:0;border:none;background:transparent">
              <tbody>`;
      
      group.items.forEach((e) => {
        rows += _pdfSingleExRow(e, params, globalNum++, true);
      });
      
      rows += `</tbody></table></div></td></tr>`;
    } else {
      // Exercice simple
      rows += _pdfSingleExRow(group.ex, params, globalNum++, false);
    }
  });
  
  return rows;
}

function _pdfSingleExRow(e, params, num, inSuperset) {
  const dbEx = window.exerciseDb && window.exerciseDb.find(x => x.name === e.name);
  const photo = e.photo || (dbEx ? dbEx.photo : '');
  const video = e.video || (dbEx ? dbEx.video : '');
  const isEnergetic = e.exType === 'energetique';
  
  let photoHtml = '';
  if (photo) {
    photoHtml = `<img src="${h(photo)}" style="width:30px;height:30px;object-fit:contain;border-radius:2pt;margin-right:4pt" onerror="this.style.display='none'">`;
  }
  
  let videoHtml = '';
  if (video) {
    videoHtml = `<div style="margin-top:2pt"><a href="${h(video)}" target="_blank" style="color:#3b82f6;text-decoration:none;font-size:7pt;font-family:'Barlow Condensed',sans-serif;font-weight:700">▶ VIDÉO</a></div>`;
  }
  
  let nameHtml = h(e.name || '');
  if (isEnergetic) {
    nameHtml = `⚡ ${nameHtml}`;
  }
  
  let paramsHtml = '';
  if (isEnergetic) {
    const params = [];
    if (e.sets) params.push(`${e.sets} séries`);
    if (e.reps) params.push(`${e.reps} reps`);
    if (e.workTime && e.restTime) params.push(`(${e.workTime}/${e.restTime})`);
    if (e.restSet) params.push(`- ${e.restSet} r`);
    paramsHtml = `<td colspan="5" style="color:#3b82f6;font-weight:700">${params.join(' ')}</td>`;
  } else if (params.mode === 'classic') {
    paramsHtml = `<td>${e.sets||'—'}</td><td style="color:#d08000;font-weight:bold">${e.reps||'—'}</td><td>${e.tst||'—'}</td><td>${e.restSet||'—'}</td><td>${e.rpeTarget||'—'}</td>`;
  } else {
    paramsHtml = `<td colspan="5">${e.reps||''} ${e.tst?'• '+e.tst:''}</td>`;
  }
  
  return `<tr style="${inSuperset ? 'background:rgba(208,128,0,0.05)' : ''}">
    <td style="font-family:'Barlow Condensed',sans-serif;font-weight:900;color:#94a3b8;vertical-align:middle">${String(num).padStart(2,'0')}</td>
    <td style="font-family:'Barlow Condensed',sans-serif;font-weight:900;vertical-align:middle">
      <div style="display:flex;align-items:center">
        ${photoHtml}
        <span>${nameHtml}</span>
      </div>
      ${videoHtml}
    </td>
    ${paramsHtml}
    <td style="font-size:8pt;color:#64748b;vertical-align:middle">${e.desc||e.comment||'—'}</td>
  </tr>`;
}

// PDF depuis progression (stats)
function generateProgressPDF() {
  if (!currentClient) { toast('Ouvrez une fiche client','w'); return; }
  const records = _clientPRData?.records || {};
  let html = _pdfBase(currentClient.name||currentClient.code);
  html += `<h2>RECORDS PERSONNELS</h2>
  <p style="margin-bottom:12pt;color:#64748b;font-size:9pt">Formule Epley : 1RM théo = poids × (1 + reps/30)</p>
  <table>
    <thead><tr><th>Exercice</th><th>Meilleur 1RM</th><th>Dernière entrée</th><th>Nb entrées</th></tr></thead>
    <tbody>${Object.keys(records).sort().map(name => {
      const ex = records[name];
      const last = (ex.history||[]).slice().sort((a,b)=>new Date(b.date)-new Date(a.date))[0];
      return `<tr><td style="font-weight:bold">${h(name)}</td><td><span class="badge badge-gold">${ex.best1RM||0} kg</span></td><td>${last?new Date(last.date).toLocaleDateString('fr-FR'):'—'}</td><td>${(ex.history||[]).length}</td></tr>`;
    }).join('')}</tbody>
  </table></body></html>`;
  const win = window.open('','_blank','width=900,height=700');
  if (!win) { toast('Autorisez les popups','w'); return; }
  win.document.write(html); win.document.close(); win.focus();
  setTimeout(() => win.print(), 600);
}

// ── DOCUMENTS COACH → CLIENT ─────────────────────────

let _clientDocuments = [];
let _clientDocumentReads = {};
let _clientQuestionnaires = [];
let _questionnaireAccessError = false;

function clientDocumentValidityLabel(doc) {
  if (!doc?.validUntil) return '';
  const date = new Date(`${doc.validUntil}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  const expired = doc.validUntil < new Date().toISOString().slice(0,10);
  return ` · ${expired ? 'Expiré le' : 'Valide jusqu’au'} ${date.toLocaleDateString('fr-FR')}`;
}

async function loadClientDocuments() {
  if (!currentClient) return;
  try {
    const clientRef = window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id);
    const [documentsSnap, readsResult] = await Promise.all([
      window.fdb.getDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'data','documents')),
      window.fdb.getDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'data','documentReads')).catch(() => null)
    ]);
    _clientDocuments = (documentsSnap.exists && documentsSnap.data()?.docs) ? documentsSnap.data().docs : [];
    const readsData = readsResult?.exists ? readsResult.data() : null;
    _clientDocumentReads = readsData?.reads && typeof readsData.reads === 'object' ? readsData.reads : {};
    try {
      const questionnairesSnap = await window.fdb.getDocs(clientRef.collection('questionnaires'));
      _clientQuestionnaires = questionnairesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      _questionnaireAccessError = false;
    } catch (_) {
      _clientQuestionnaires = [];
      _questionnaireAccessError = true;
    }
  } catch(e) {
    console.error('Chargement des ressources client impossible', e);
    _clientDocuments = [];
    _clientDocumentReads = {};
    _clientQuestionnaires = [];
    _questionnaireAccessError = true;
  }
}

function renderDocumentsTab() {
  const el = document.getElementById('sub-documents'); if (!el) return;
  el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.5rem;flex-wrap:wrap;gap:1rem">
    <div>
      <h4 style="font-size:1.5rem;font-weight:900;font-style:italic;text-transform:uppercase">DOCUMENTS CLIENT</h4>
      <p style="font-size:.65rem;color:var(--muted);margin-top:.25rem">Fichiers visibles par le client dans son espace.</p>
    </div>
    <button onclick="openModal('modal-add-doc')" class="btn btn-primary btn-sm">+ AJOUTER</button>
  </div>
  ${!_clientDocuments.length
    ? `<div class="card" style="padding:3rem;text-align:center"><p style="color:var(--muted);font-style:italic">Aucun document. Ajoutez des PDFs, images ou liens.</p></div>`
    : `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:1rem">
        ${_clientDocuments.map((doc,i) => `<div class="card" style="padding:1.25rem">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:.75rem">
            <div style="flex:1">
              <div style="font-size:1.5rem;margin-bottom:.5rem">${doc.type==='image'?'🖼':'📄'}</div>
              <div style="font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:900;font-style:italic;margin-bottom:.25rem">${h(doc.title)}</div>
              <div style="font-size:.65rem;color:var(--muted)">${new Date(doc.addedAt).toLocaleDateString('fr-FR')}</div>
              <div style="font-size:.65rem;color:var(--gold);margin-top:.35rem">${h(doc.category || 'Autre')}${h(clientDocumentValidityLabel(doc))}</div>
              <div style="font-size:.62rem;color:${_clientDocumentReads[doc.id] ? 'var(--green)' : 'var(--muted)'};margin-top:.25rem">${_clientDocumentReads[doc.id] ? 'Lu le ' + h(new Date(_clientDocumentReads[doc.id]).toLocaleDateString('fr-FR')) : 'Non lu par le client'}</div>
              ${doc.notes?`<p style="font-size:.7rem;color:var(--muted);margin-top:.4rem;font-style:italic">${h(doc.notes)}</p>`:''}
            </div>
            <div style="display:flex;flex-direction:column;gap:.4rem">
              <a href="${h(doc.url)}" target="_blank" class="btn btn-gold btn-sm" onclick="openDocument(event,'${h(doc.url)}','${doc.type||'pdf'}');return false">Ouvrir</a>
              <label style="font-size:.6rem;color:var(--muted)">Catégorie
                <select class="inp" onchange="updateClientDocumentMeta(${i},'category',this.value)" style="font-size:.65rem;padding:.35rem">
                  ${['Programme','Nutrition','Bilan','Administratif','Autre'].map(category => `<option value="${category}" ${(doc.category || 'Autre') === category ? 'selected' : ''}>${category}</option>`).join('')}
                </select>
              </label>
              <label style="font-size:.6rem;color:var(--muted)">Expiration
                <input class="inp" type="date" value="${h(doc.validUntil || '')}" onchange="updateClientDocumentMeta(${i},'validUntil',this.value)" style="font-size:.65rem;padding:.35rem">
              </label>
              <button onclick="deleteDocument(${i})" class="btn btn-danger btn-sm">Suppr.</button>
            </div>
          </div>
        </div>`).join('')}
      </div>`}
  <section style="margin-top:2rem">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1rem">
      <div><h4 style="font-size:1.25rem;font-weight:900;font-style:italic;text-transform:uppercase">QUESTIONNAIRES</h4><p style="font-size:.65rem;color:var(--muted);margin-top:.25rem">Les réponses restent attachées à la fiche de ce client.</p></div>
      <button class="btn btn-primary btn-sm" onclick="openQuestionnaireEditor()">+ CRÉER</button>
    </div>
    ${_questionnaireAccessError ? '<div class="card" style="padding:1rem;color:var(--muted)">Questionnaires indisponibles : les règles Firestore doivent autoriser cette fonction avant son activation.</div>' : renderCoachQuestionnaires()}
  </section>`;
}

async function saveDocument() {
  if (!currentClient) return;
  const title = document.getElementById('doc-title')?.value.trim();
  const type = document.getElementById('doc-type')?.value || 'pdf';
  const category = document.getElementById('doc-category')?.value || 'Autre';
  const validUntil = document.getElementById('doc-valid-until')?.value || '';
  const urlVal = document.getElementById('doc-url')?.value.trim();
  const notes = document.getElementById('doc-notes')?.value.trim() || '';
  const file = document.getElementById('doc-file')?.files[0];
  if (!title) { toast('Titre requis','w'); return; }
  let finalUrl = urlVal;
  if (file) {
    if (file.size > 2097152) { toast('Fichier trop lourd (max 2 Mo)','w'); return; }
    finalUrl = await new Promise((res,rej) => { const r = new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(file); });
  }
  if (!finalUrl) { toast('URL ou fichier requis','w'); return; }
  const newDoc = { id:'doc_'+Date.now(), title, type, category, validUntil, url:finalUrl, notes, addedAt:new Date().toISOString() };
  _clientDocuments.push(newDoc);
  try {
    await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'data','documents'), { docs: _clientDocuments });
    closeModal('modal-add-doc');
    renderDocumentsTab();
    toast('Document ajouté !','s');
  } catch (error) {
    _clientDocuments = _clientDocuments.filter(doc => doc.id !== newDoc.id);
    console.error('Enregistrement du document impossible');
    toast('Impossible d’enregistrer le document. Vérifie sa taille et ta connexion.','e');
  }
}

async function updateClientDocumentMeta(index, field, value) {
  if (!currentClient || !['category', 'validUntil'].includes(field)) return;
  const doc = _clientDocuments[index];
  if (!doc) return;
  doc[field] = value;
  try {
    await window.fdb.setDoc(
      window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'data','documents'),
      { docs: _clientDocuments }
    );
    toast('Document mis à jour','s');
  } catch (error) {
    console.error('Mise à jour du document impossible', error);
    toast('Impossible de modifier ce document','e');
    await loadClientDocuments();
    renderDocumentsTab();
  }
}

async function deleteDocument(idx) {
  if (!currentClient) return;
  if (!window.confirm('Supprimer ce document de l’espace client ?')) return;
  const documentId = _clientDocuments[idx]?.id;
  const previousDocuments = [..._clientDocuments];
  _clientDocuments.splice(idx, 1);
  try {
    await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'data','documents'), { docs: _clientDocuments });
    if (documentId && _clientDocumentReads[documentId]) {
      delete _clientDocumentReads[documentId];
      await window.fdb.setDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'data','documentReads'), { reads: _clientDocumentReads });
    }
  } catch (error) {
    _clientDocuments = previousDocuments;
    console.error('Suppression du document impossible');
    toast('Impossible de supprimer ce document','e');
    renderDocumentsTab();
    return;
  }
  renderDocumentsTab();
  toast('Document supprimé','i');
}

async function markClientDocumentRead(documentId) {
  const authUser = window.currentAuthUser || _auth.currentUser;
  if (!currentUser || currentUser.isCoach || !authUser || authUser.isAnonymous) {
    toast('Connecte-toi avec ton compte e-mail pour confirmer la lecture.','w');
    return;
  }
  try {
    _clientDocumentReads = { ..._clientDocumentReads, [documentId]: new Date().toISOString() };
    await window.fdb.setDoc(
      window.fdb.doc(window.db,'apps',APP_ID,'clients',currentUser.id,'data','documentReads'),
      { reads: _clientDocumentReads }
    );
    await renderClientDocuments();
  } catch (error) {
    console.error('Confirmation de lecture impossible', error);
    toast('Impossible de confirmer la lecture','e');
  }
}

function questionnaireQuestionMarkup(question, index, answers = {}, disabled = false) {
  const id = question.id || `question-${index}`;
  const value = answers[id];
  const disabledAttr = disabled ? 'disabled' : '';
  const label = `<label style="display:block;font-weight:800;margin-bottom:.5rem">${h(question.label)}${question.required ? ' <span style="color:#c8102e">*</span>' : ''}</label>`;
  if (question.type === 'long-text') {
    return `<div class="questionnaire-question" data-question-id="${h(id)}" data-question-type="long-text" data-required="${question.required ? '1' : '0'}">${label}<textarea class="inp" rows="3" maxlength="2000" ${disabledAttr}>${h(value || '')}</textarea></div>`;
  }
  if (question.type === 'number') {
    return `<div class="questionnaire-question" data-question-id="${h(id)}" data-question-type="number" data-required="${question.required ? '1' : '0'}">${label}<input class="inp" type="number" step="any" value="${h(value ?? '')}" ${disabledAttr}></div>`;
  }
  if (question.type === 'yes-no') {
    return `<div class="questionnaire-question" data-question-id="${h(id)}" data-question-type="yes-no" data-required="${question.required ? '1' : '0'}">${label}<select class="inp" ${disabledAttr}><option value="">Choisir…</option><option value="yes" ${value === 'yes' ? 'selected' : ''}>Oui</option><option value="no" ${value === 'no' ? 'selected' : ''}>Non</option></select></div>`;
  }
  if (question.type === 'scale') {
    return `<div class="questionnaire-question" data-question-id="${h(id)}" data-question-type="scale" data-required="${question.required ? '1' : '0'}">${label}<select class="inp" ${disabledAttr}><option value="">Choisir une note de 1 à 10…</option>${Array.from({ length:10 },(_,index) => index + 1).map(number => `<option value="${number}" ${String(value) === String(number) ? 'selected' : ''}>${number} / 10</option>`).join('')}</select></div>`;
  }
  if (question.type === 'single' || question.type === 'multiple') {
    const options = Array.isArray(question.options) ? question.options : [];
    if (question.type === 'single') {
      return `<div class="questionnaire-question" data-question-id="${h(id)}" data-question-type="single" data-required="${question.required ? '1' : '0'}">${label}<select class="inp" ${disabledAttr}><option value="">Choisir…</option>${options.map(option => `<option value="${h(option)}" ${value === option ? 'selected' : ''}>${h(option)}</option>`).join('')}</select></div>`;
    }
    const selected = Array.isArray(value) ? value : [];
    return `<fieldset class="questionnaire-question" data-question-id="${h(id)}" data-question-type="multiple" data-required="${question.required ? '1' : '0'}" style="border:0;padding:0;margin:0">${label}<div style="display:grid;gap:.4rem">${options.map(option => `<label style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" value="${h(option)}" ${selected.includes(option) ? 'checked' : ''} ${disabledAttr}>${h(option)}</label>`).join('')}</div></fieldset>`;
  }
  return `<div class="questionnaire-question" data-question-id="${h(id)}" data-question-type="text" data-required="${question.required ? '1' : '0'}">${label}<input class="inp" type="text" maxlength="500" value="${h(value || '')}" ${disabledAttr}></div>`;
}

function renderClientQuestionnaire(questionnaire, response, mayRespond) {
  const sameVersion = Number(response?.questionnaireVersion || 0) === Number(questionnaire.version || 1);
  const canEdit = mayRespond;
  const answers = response?.answers || {};
  return `<article class="card" style="padding:1.1rem;margin-bottom:.75rem">
    <div style="display:flex;justify-content:space-between;gap:.75rem;align-items:flex-start;flex-wrap:wrap">
      <div><h4 style="font-size:1rem;font-weight:900">${h(questionnaire.title || 'Questionnaire')}</h4>
        ${questionnaire.description ? `<p style="font-size:.72rem;color:var(--muted);margin-top:.25rem">${h(questionnaire.description)}</p>` : ''}
        ${questionnaire.sensitive ? '<p style="font-size:.68rem;color:var(--orange);margin-top:.35rem">Ce questionnaire est signalé comme sensible. Tu peux choisir de ne pas répondre.</p>' : ''}
      </div>
      <span class="badge ${response?.submittedAt && sameVersion ? 'badge-gold' : ''}">${response?.submittedAt && sameVersion ? 'Envoyé' : sameVersion ? 'À remplir' : 'Nouvelle version'}</span>
    </div>
    ${questionnaire.dueDate ? `<p style="font-size:.65rem;color:var(--muted);margin:.5rem 0">À compléter avant le ${h(new Date(questionnaire.dueDate).toLocaleDateString('fr-FR'))}</p>` : ''}
    <form onsubmit="submitClientQuestionnaire(event,'${h(questionnaire.id)}')" style="display:grid;gap:.85rem;margin-top:1rem">
      ${(questionnaire.questions || []).map((question,index) => questionnaireQuestionMarkup(question,index,answers,!canRespond)).join('')}
      ${questionnaire.sensitive && canRespond ? `<label style="display:flex;gap:.55rem;align-items:flex-start;font-size:.68rem;color:var(--muted)"><input id="questionnaire-consent-${h(questionnaire.id)}" type="checkbox" style="margin-top:.12rem"><span>J’accepte de transmettre volontairement ces réponses à mon coach pour le suivi de mon accompagnement.</span></label>` : ''}
      ${canRespond ? `<button class="btn btn-primary btn-sm" type="submit">${response?.submittedAt && sameVersion ? 'Mettre à jour mes réponses' : 'Envoyer mes réponses'}</button>` : ''}
    </form>
  </article>`;
}

async function submitClientQuestionnaire(event, questionnaireId) {
  event.preventDefault();
  const authUser = window.currentAuthUser || _auth.currentUser;
  const clientId = currentUser?.id;
  const questionnaire = _clientQuestionnaires.find(item => item.id === questionnaireId);
  if (!clientId || !questionnaire || !authUser || authUser.isAnonymous || currentUser.isCoach) {
    toast('Connecte-toi avec ton compte client par e-mail pour répondre.','w');
    return;
  }
  const consented = !questionnaire.sensitive
    || document.getElementById(`questionnaire-consent-${questionnaireId}`)?.checked === true;
  if (!consented) {
    toast('Confirme ton accord ou laisse ce questionnaire sans réponse.','w');
    return;
  }
  const form = event.currentTarget;
  const answers = {};
  for (const row of form.querySelectorAll('.questionnaire-question')) {
    const id = row.dataset.questionId;
    const type = row.dataset.questionType;
    let value;
    if (type === 'multiple') value = Array.from(row.querySelectorAll('input[type="checkbox"]:checked')).map(input => input.value);
    else value = row.querySelector('input,textarea,select')?.value?.trim?.() ?? row.querySelector('input,textarea,select')?.value ?? '';
    if (row.dataset.required === '1' && (Array.isArray(value) ? !value.length : value === '')) {
      toast('Réponds aux questions obligatoires avant l’envoi.','w');
      row.scrollIntoView({ behavior:'smooth', block:'center' });
      return;
    }
    answers[id] = value;
  }
  const now = new Date().toISOString();
  const responseRef = window.fdb.doc(window.db,'apps',APP_ID,'clients',clientId,'questionnaires',questionnaireId,'responses',authUser.uid);
  try {
    await window.fdb.setDoc(responseRef, {
      answers,
      respondentUid: authUser.uid,
      questionnaireVersion: Number(questionnaire.version || 1),
      consentAccepted: !!questionnaire.sensitive && consented,
      consentAt: questionnaire.sensitive && consented ? now : '',
      submittedAt: now,
      updatedAt: now
    });
    toast('Réponses envoyées à ton coach.','s');
    await renderClientDocuments();
  } catch (error) {
    console.error('Envoi du questionnaire impossible', error);
    toast('Envoi impossible. Vérifie ta connexion puis réessaie.','e');
  }
}

function renderCoachQuestionnaires() {
  if (!_clientQuestionnaires.length) return '<div class="card" style="padding:1rem;color:var(--muted)">Aucun questionnaire pour ce client.</div>';
  return `<div style="display:grid;gap:.65rem">${_clientQuestionnaires.map(questionnaire => `<article class="card" style="padding:1rem;display:flex;justify-content:space-between;gap:.75rem;align-items:center;flex-wrap:wrap">
    <div><strong>${h(questionnaire.title || 'Questionnaire')}</strong><div style="font-size:.65rem;color:var(--muted);margin-top:.2rem">Version ${Number(questionnaire.version || 1)}${questionnaire.sensitive ? ' · Sensible' : ''}${questionnaire.dueDate ? ` · Échéance ${h(new Date(questionnaire.dueDate).toLocaleDateString('fr-FR'))}` : ''}</div></div>
    <div style="display:flex;gap:.5rem;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="openQuestionnaireEditor('${h(questionnaire.id)}')">Modifier</button><button class="btn btn-ghost btn-sm" onclick="showQuestionnaireVersions('${h(questionnaire.id)}')">Historique</button><button class="btn btn-gold btn-sm" onclick="showQuestionnaireResponses('${h(questionnaire.id)}')">Voir les réponses</button></div>
  </article>`).join('')}</div>`;
}

function questionnaireQuestionEditorMarkup(question = {}, index = 0) {
  const options = Array.isArray(question.options) ? question.options.join('\n') : '';
  const id = question.id || `q_${Date.now()}_${index}`;
  return `<div class="question-editor-row card" style="padding:.9rem;display:grid;gap:.6rem">
    <input type="hidden" class="question-id" value="${h(id)}">
    <input class="inp question-label" maxlength="180" placeholder="Question" value="${h(question.label || '')}">
    <div class="grid-2" style="gap:.6rem">
      <select class="inp question-type"><option value="text" ${question.type === 'text' || !question.type ? 'selected' : ''}>Réponse courte</option><option value="long-text" ${question.type === 'long-text' ? 'selected' : ''}>Réponse longue</option><option value="number" ${question.type === 'number' ? 'selected' : ''}>Nombre</option><option value="scale" ${question.type === 'scale' ? 'selected' : ''}>Échelle de 1 à 10</option><option value="yes-no" ${question.type === 'yes-no' ? 'selected' : ''}>Oui / Non</option><option value="single" ${question.type === 'single' ? 'selected' : ''}>Choix unique</option><option value="multiple" ${question.type === 'multiple' ? 'selected' : ''}>Choix multiples</option></select>
      <label style="display:flex;gap:.4rem;align-items:center;font-size:.7rem"><input class="question-required" type="checkbox" ${question.required ? 'checked' : ''}>Obligatoire</label>
    </div>
    <textarea class="inp question-options" rows="2" maxlength="3600" placeholder="Choix (120 caractères max), un par ligne">${h(options)}</textarea>
    <button type="button" class="btn btn-ghost btn-sm" onclick="this.closest('.question-editor-row').remove()">Retirer la question</button>
  </div>`;
}

function addQuestionnaireQuestion(question = {}) {
  const list = document.getElementById('questionnaire-question-list');
  if (!list) return;
  const index = list.querySelectorAll('.question-editor-row').length;
  list.insertAdjacentHTML('beforeend', questionnaireQuestionEditorMarkup(question,index));
}

function openQuestionnaireEditor(questionnaireId = '') {
  const existing = _clientQuestionnaires.find(item => item.id === questionnaireId);
  const modalId = 'modal-client-questionnaire';
  document.getElementById(modalId)?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div id="${modalId}" class="modal-bg" role="dialog" aria-modal="true" aria-labelledby="questionnaire-editor-title">
    <div class="card" style="width:min(100%,680px);max-height:92vh;overflow:auto;padding:1.4rem">
      <h3 id="questionnaire-editor-title" style="font-size:1.25rem;font-weight:900;margin-bottom:1rem">${existing ? 'Modifier le questionnaire' : 'Créer un questionnaire'}</h3>
      <div style="display:grid;gap:.75rem">
        <label style="font-size:.7rem">Titre *<input id="questionnaire-title" class="inp" maxlength="120" value="${h(existing?.title || '')}" style="margin-top:.3rem"></label>
        <label style="font-size:.7rem">Présentation<textarea id="questionnaire-description" class="inp" rows="2" maxlength="500" style="margin-top:.3rem">${h(existing?.description || '')}</textarea></label>
        <label style="display:flex;gap:.5rem;align-items:flex-start;font-size:.7rem"><input id="questionnaire-sensitive" type="checkbox" ${existing?.sensitive ? 'checked' : ''}><span>Signaler ce questionnaire comme sensible et demander un accord explicite avant l’envoi.</span></label>
        <label style="font-size:.7rem">Date limite (facultative)<input id="questionnaire-due-date" class="inp" type="date" value="${h(existing?.dueDate || '')}" style="margin-top:.3rem"></label>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:.75rem"><strong>Questions</strong><button class="btn btn-ghost btn-sm" type="button" onclick="addQuestionnaireQuestion()">+ Ajouter</button></div>
        <div id="questionnaire-question-list" style="display:grid;gap:.65rem">${(existing?.questions || []).map((question,index) => questionnaireQuestionEditorMarkup(question,index)).join('')}</div>
        <p style="font-size:.65rem;color:var(--muted)">Les anciennes versions restent conservées. Ne collecte que les informations nécessaires et explique au client l’usage des réponses.</p>
        <div style="display:flex;gap:.6rem;justify-content:flex-end"><button class="btn btn-ghost" onclick="document.getElementById('${modalId}').remove()">Annuler</button><button class="btn btn-primary" onclick="saveQuestionnaire('${h(questionnaireId)}')">Enregistrer</button></div>
      </div>
    </div>
  </div>`);
  if (!existing) addQuestionnaireQuestion();
}

async function saveQuestionnaire(questionnaireId = '') {
  if (!currentClient) return;
  const title = document.getElementById('questionnaire-title')?.value.trim();
  if (!title) { toast('Le titre est obligatoire.','w'); return; }
  const questions = Array.from(document.querySelectorAll('#questionnaire-question-list .question-editor-row')).map((row,index) => {
    const type = row.querySelector('.question-type')?.value || 'text';
    return {
      id: row.querySelector('.question-id')?.value || `q_${Date.now()}_${index}`,
      label: row.querySelector('.question-label')?.value.trim() || '',
      type,
      required: !!row.querySelector('.question-required')?.checked,
      options: ['single','multiple'].includes(type)
        ? (row.querySelector('.question-options')?.value || '').split('\n').map(option => option.trim().slice(0,120)).filter(Boolean).slice(0,30)
        : []
    };
  }).filter(question => question.label);
  if (!questions.length) { toast('Ajoute au moins une question.','w'); return; }
  if (questions.some(question => ['single','multiple'].includes(question.type) && !question.options.length)) {
    toast('Ajoute au moins un choix aux questions à options.','w');
    return;
  }
  const existing = _clientQuestionnaires.find(item => item.id === questionnaireId);
  const id = questionnaireId || `questionnaire_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
  const version = Number(existing?.version || 0) + 1;
  const now = new Date().toISOString();
  const payload = {
    title,
    description: document.getElementById('questionnaire-description')?.value.trim() || '',
    dueDate: document.getElementById('questionnaire-due-date')?.value || '',
    sensitive: !!document.getElementById('questionnaire-sensitive')?.checked,
    questions,
    version,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
  const parentRef = window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'questionnaires',id);
  const versionRef = window.fdb.doc(window.db,'apps',APP_ID,'clients',currentClient.id,'questionnaires',id,'versions',String(version));
  try {
    const batch = window.fdb.writeBatch(window.db);
    batch.set(parentRef,payload);
    batch.set(versionRef,{ ...payload, version });
    await batch.commit();
    document.getElementById('modal-client-questionnaire')?.remove();
    await loadClientDocuments();
    renderDocumentsTab();
    toast('Questionnaire enregistré.','s');
  } catch (error) {
    console.error('Enregistrement du questionnaire impossible', error);
    toast('Impossible d’enregistrer le questionnaire.','e');
  }
}

async function showQuestionnaireResponses(questionnaireId) {
  if (!currentClient) return;
  const questionnaire = _clientQuestionnaires.find(item => item.id === questionnaireId);
  const modalId = 'modal-questionnaire-responses';
  try {
    const responseCollection = window.fdb.collection(window.db,'apps',APP_ID,'clients',currentClient.id,'questionnaires',questionnaireId,'responses');
    const [snapshot, versionsSnapshot] = await Promise.all([
      window.fdb.getDocs(responseCollection),
      window.fdb.getDocs(window.fdb.collection(window.db,'apps',APP_ID,'clients',currentClient.id,'questionnaires',questionnaireId,'versions'))
    ]);
    const versions = Object.fromEntries(versionsSnapshot.docs.map(doc => [doc.id,doc.data()]));
    const responseCards = snapshot.docs.map(doc => {
      const data = doc.data() || {};
      const answers = data.answers || {};
      const versionQuestions = versions[String(data.questionnaireVersion || 1)]?.questions || questionnaire?.questions || [];
      const questionMap = Object.fromEntries(versionQuestions.map(question => [question.id,question.label]));
      return `<article class="card" style="padding:1rem;margin:.75rem 0"><div style="font-size:.65rem;color:var(--muted);margin-bottom:.6rem">Version ${Number(data.questionnaireVersion || 1)} · ${data.submittedAt ? h(new Date(data.submittedAt).toLocaleString('fr-FR')) : 'Brouillon'}${data.consentAccepted ? ' · Accord enregistré' : ''}</div>
        ${Object.entries(answers).map(([id,value]) => `<div style="padding:.5rem 0;border-top:1px solid var(--border)"><strong style="font-size:.72rem">${h(questionMap[id] || 'Question archivée')}</strong><p style="font-size:.78rem;margin-top:.2rem;white-space:pre-wrap">${h(String(Array.isArray(value) ? value.join(', ') : value ?? ''))}</p></div>`).join('')}
      </article>`;
    });
    document.getElementById(modalId)?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div id="${modalId}" class="modal-bg" role="dialog" aria-modal="true"><div class="card" style="width:min(100%,620px);max-height:90vh;overflow:auto;padding:1.3rem"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="font-size:1.15rem;font-weight:900">${h(questionnaire?.title || 'Réponses')}</h3><button class="btn btn-ghost btn-sm" onclick="document.getElementById('${modalId}').remove()">Fermer</button></div>${responseCards.join('') || '<p class="card" style="padding:1rem;color:var(--muted)">Aucune réponse reçue.</p>'}</div></div>`);
  } catch (error) {
    console.error('Lecture des réponses impossible', error);
    toast('Impossible de charger les réponses.','e');
  }
}

async function showQuestionnaireVersions(questionnaireId) {
  if (!currentClient) return;
  const questionnaire = _clientQuestionnaires.find(item => item.id === questionnaireId);
  const modalId = 'modal-questionnaire-versions';
  try {
    const versions = await window.fdb.getDocs(window.fdb.collection(
      window.db,'apps',APP_ID,'clients',currentClient.id,'questionnaires',questionnaireId,'versions'
    ));
    const items = versions.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      .sort((left,right) => Number(right.version || right.id) - Number(left.version || left.id));
    document.getElementById(modalId)?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div id="${modalId}" class="modal-bg" role="dialog" aria-modal="true">
      <div class="card" style="width:min(100%,620px);max-height:90vh;overflow:auto;padding:1.3rem">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem"><h3 style="font-size:1.15rem;font-weight:900">${h(questionnaire?.title || 'Historique')}</h3><button class="btn btn-ghost btn-sm" onclick="document.getElementById('${modalId}').remove()">Fermer</button></div>
        ${items.map(item => `<article class="card" style="padding:.9rem;margin:.65rem 0"><strong>Version ${Number(item.version || item.id)}</strong><span style="font-size:.65rem;color:var(--muted);margin-left:.5rem">${item.updatedAt ? h(new Date(item.updatedAt).toLocaleString('fr-FR')) : ''}</span><p style="font-size:.75rem;margin-top:.4rem">${h(item.description || '')}</p><ul style="font-size:.72rem;padding-left:1.2rem;margin-top:.4rem">${(item.questions || []).map(question => `<li>${h(question.label)}${question.required ? ' · obligatoire' : ''}</li>`).join('')}</ul></article>`).join('') || '<p style="color:var(--muted);margin-top:1rem">Aucune version archivée.</p>'}
      </div>
    </div>`);
  } catch (error) {
    console.error('Lecture de l’historique impossible', error);
    toast('Impossible de charger l’historique.','e');
  }
}

// ── CLIENT VIEW: DOCUMENTS SECTION ───────────────────

async function renderClientDocuments() {
  const el = document.getElementById('client-docs-section'); if (!el) return;
  const cid = currentUser?.isCoach ? currentClient?.id : currentUser?.id;
  if (!cid) return;
  try {
    const clientRef = window.fdb.doc(window.db,'apps',APP_ID,'clients',cid);
    const [documentsSnap, readsResult] = await Promise.all([
      window.fdb.getDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',cid,'data','documents')),
      window.fdb.getDoc(window.fdb.doc(window.db,'apps',APP_ID,'clients',cid,'data','documentReads')).catch(() => null)
    ]);
    const docs = (documentsSnap.exists && documentsSnap.data()?.docs) ? documentsSnap.data().docs : [];
    const reads = readsResult?.exists && readsResult.data()?.reads ? readsResult.data().reads : {};
    const authUser = window.currentAuthUser || _auth.currentUser;
    const mayRespond = !currentUser?.isCoach && authUser && !authUser.isAnonymous;
    let questionnaires = [];
    try {
      const questionnairesSnap = await window.fdb.getDocs(clientRef.collection('questionnaires'));
      questionnaires = questionnairesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      _questionnaireAccessError = false;
    } catch (_) {
      _questionnaireAccessError = true;
    }
    _clientQuestionnaires = questionnaires;
    const responseEntries = mayRespond ? await Promise.all(questionnaires.map(async questionnaire => {
      try {
        const ref = window.fdb.doc(window.db,'apps',APP_ID,'clients',cid,'questionnaires',questionnaire.id,'responses',authUser.uid);
        const responseSnap = await window.fdb.getDoc(ref);
        return [questionnaire.id, responseSnap.exists ? responseSnap.data() : null];
      } catch (_) { return [questionnaire.id, null]; }
    })) : [];
    const responses = Object.fromEntries(responseEntries);
    const documentsTab = document.getElementById('ctab-documents');
    if (documentsTab && !currentUser?.isCoach) {
      const pendingCount = questionnaires.filter(questionnaire =>
        !responses[questionnaire.id]?.submittedAt
        || Number(responses[questionnaire.id]?.questionnaireVersion || 0) !== Number(questionnaire.version || 1)
      ).length;
      documentsTab.textContent = pendingCount ? `Mes Documents · ${pendingCount} à remplir` : 'Mes Documents';
    }
    el.classList.remove('hidden');
    el.innerHTML = `<section style="margin-top:1.5rem">
        <h3 style="font-size:1.75rem;font-weight:900;font-style:italic;text-transform:uppercase;margin-bottom:1rem">MES DOCUMENTS</h3>
        ${docs.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:1rem">
          ${docs.map(doc=>`<article class="card" style="padding:1.1rem">
            <div style="display:flex;align-items:center;gap:.65rem"><span style="font-size:1.5rem">${doc.type==='image'?'🖼':'📄'}</span><strong style="font-family:'Barlow Condensed',sans-serif;font-size:1rem">${h(doc.title)}</strong></div>
            <div style="font-size:.62rem;color:var(--gold);margin-top:.45rem">${h(doc.category || 'Autre')}${h(clientDocumentValidityLabel(doc))}</div>
            ${doc.notes?`<p style="font-size:.7rem;color:var(--muted);margin-top:.4rem">${h(doc.notes)}</p>`:''}
            <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.75rem">
              <button class="btn btn-gold btn-sm" onclick="openDocument(event,'${h(doc.url)}','${doc.type||'pdf'}')">Ouvrir</button>
              ${currentUser?.isCoach ? '' : `<button class="btn btn-ghost btn-sm" onclick="markClientDocumentRead('${h(doc.id)}')">${reads[doc.id] ? `Lu le ${h(new Date(reads[doc.id]).toLocaleDateString('fr-FR'))}` : 'Marquer comme lu'}</button>`}
            </div>
          </article>`).join('')}
        </div>` : `<div class="card" style="padding:1.5rem;color:var(--muted)">Aucun document partagé pour le moment.</div>`}
      </section>
      <section style="margin-top:2rem">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;flex-wrap:wrap;margin-bottom:1rem">
          <div><h3 style="font-size:1.75rem;font-weight:900;font-style:italic;text-transform:uppercase">QUESTIONNAIRES</h3><p style="font-size:.7rem;color:var(--muted);margin-top:.25rem">Tes réponses sont visibles par ton coach référent.</p></div>
          ${questionnaires.some(q => !responses[q.id]?.submittedAt) && !currentUser?.isCoach ? '<span class="badge badge-gold">À compléter</span>' : ''}
        </div>
        ${_questionnaireAccessError ? '<div class="card" style="padding:1.5rem;color:var(--muted)">Les questionnaires seront disponibles après validation des règles Firestore.</div>' : questionnaires.length ? questionnaires.map(q => renderClientQuestionnaire(q, responses[q.id], mayRespond)).join('') : '<div class="card" style="padding:1.5rem;color:var(--muted)">Aucun questionnaire à remplir.</div>'}
        ${!mayRespond && !currentUser?.isCoach && questionnaires.length ? '<p style="font-size:.7rem;color:var(--muted);margin-top:.75rem">Connecte-toi avec ton compte e-mail pour envoyer tes réponses.</p>' : ''}
      </section>`;
  } catch(e) { console.error(e); }
}
