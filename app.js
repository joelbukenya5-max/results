'use strict';
const API = window.SPSS_API, CLASSES = ['S1','S2','S3','S4','S5','S6'], TERMS = ['I','II','III'];
const isA = c => c === 'S5' || c === 'S6';
let B = null, token = localStorage.getItem('spss_token'), cur = 'marks';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const opts = (arr, sel) => arr.map(a => { const [v, l] = Array.isArray(a) ? a : [a, a]; return `<option value="${esc(v)}"${v == sel ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
const view = h => { $('#view').innerHTML = h; };
const closeDlg = () => $('#dlg').close();
function dlg(h) { $('#dlg').innerHTML = h; $('#dlg').showModal(); }
function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = bad ? 'bad' : ''; t.style.display = 'block'; clearTimeout(t._t); t._t = setTimeout(() => t.style.display = 'none', 3500); }

async function api(action, p = {}) {
  $('#bar').classList.add('on');
  try {
    const res = await fetch(API, {method:'POST', body:JSON.stringify({action, token, ...p})});
    const j = await res.json();
    if (!j.ok) { if (/log in|session|disabled/i.test(j.error)) logout(); throw new Error(j.error); }
    return j.data;
  } catch (e) { toast(e.message === 'Failed to fetch' ? 'Cannot reach the server. Check config.js and your internet.' : e.message, true); throw e; }
  finally { $('#bar').classList.remove('on'); }
}

/* ---------- grading rules ---------- */
const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
const r1 = x => Math.round(x * 10 + 1e-9) / 10;
const f2 = x => x == null ? '' : Math.round(x * 100) / 100;
const DESC = {A:'Exceptional',B:'Outstanding',C:'Satisfactory',D:'Basic',E:'Elementary',P:'Pass',F:'Fail'};
function gradeO(cw, eot) {           // S1-S4: C/W 50% + EOT 50%, score out of 3. One set alone is simply halved.
  const c = num(cw), e = num(eot);
  if (c === null && e === null) return {cw:c, eot:e};
  const avg = ((c || 0) + (e || 0)) / 2, score = r1(avg * 3 / 100);
  const g = score >= 2.4 ? 'A' : score >= 2.1 ? 'B' : score >= 1.5 ? 'C' : score >= 1.2 ? 'D' : 'E';
  return {cw:c, eot:e, avg, score, g, d:DESC[g]};
}
function gradeA(vals, type) {        // S5-S6: average of the exam sets entered
  const v = vals.map(num).filter(x => x !== null);
  if (!v.length) return {};
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  let g, p;
  if (type === 'Subsidiary') { g = avg >= 50 ? 'P' : 'F'; p = g === 'P' ? 1 : 0; }
  else { g = avg >= 80 ? 'A' : avg >= 70 ? 'B' : avg >= 50 ? 'C' : avg >= 40 ? 'D' : 'E'; p = {A:5,B:4,C:3,D:2,E:1}[g]; }
  return {avg, g, p, d:DESC[g]};
}
const meanOf = v => { const n = v.map(num).filter(x => x !== null); return n.length ? n.reduce((x, y) => x + y, 0) / n.length : null; };
const setAvg = (mk, code, s, papers) => {   // average of the papers of one exam set (old single marks 'S1' count as paper 1)
  const v = [];
  for (let p = 1; p <= papers; p++) { let x = mk[code + '|S' + s + 'P' + p]; if (x === undefined && p === 1) x = mk[code + '|S' + s]; v.push(x); }
  return meanOf(v);
};
const SETLABEL = {1:'Set 1 - Beginning of term', 2:'Set 2 - Mid-term', 3:'Set 3 - End of term'};
const takes = (s, code) => { const l = (s.subjects || '').split(',').filter(Boolean); return l.length ? l.includes(code) : !isA(s.class); };

/* ---------- session ---------- */
function showLogin(msg) { $('#app').hidden = true; $('#login').hidden = false; $('#loginErr').textContent = msg || ''; }
function logout() { token = null; localStorage.removeItem('spss_token'); B = null; showLogin(); }
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  try { const r = await api('login', {username:$('#lu').value, password:$('#lp').value}); token = r.token; localStorage.setItem('spss_token', token); $('#lp').value = ''; start(); }
  catch (er) { $('#loginErr').textContent = er.message; }
};
async function start() {
  if (!token) return showLogin();
  try { B = await api('bootstrap'); } catch (e) { return; }
  $('#login').hidden = true; $('#app').hidden = false;
  $('#who').innerHTML = `${esc(B.user.name)} <button id="out">Log out</button>`; $('#out').onclick = logout;
  go(cur);
}
const refresh = async () => { B = await api('bootstrap'); go(cur); };
const MENU = [['marks','Enter marks'],['comments','Comments'],['students','Students',1],['subjects','Subjects',1],['users','Users',1],['reports','Reports',1],['sheet','Spreadsheet',1],['newyear','New year',1],['settings','Settings',1],['password','Password']];
function go(v) {
  cur = v;
  $('#nav').innerHTML = MENU.filter(m => !m[2] || B.user.role === 'admin').map(m => `<button data-v="${m[0]}" class="${m[0] === v ? 'on' : ''}">${m[1]}</button>`).join('');
  $('#nav').querySelectorAll('button').forEach(b => b.onclick = () => go(b.dataset.v));
  V[v]();
  if (isAdmin() && B.settings.term === 'III' && B.settings.promotedYear !== B.settings.year && v !== 'newyear') {
    $('#view').insertAdjacentHTML('afterbegin', '<div class="panel">It is Term III. When the term ends, <a href="#" id="bn">promote students to the next class</a>.</div>');
    $('#bn').onclick = e => { e.preventDefault(); go('newyear'); };
  }
}
const isAdmin = () => B.user.role === 'admin';
const myClasses = () => isAdmin() ? CLASSES : [...new Set(B.assignments.map(a => a.class))].sort();
const subjectsFor = cls => isAdmin() ? B.subjects.filter(s => s.level === (isA(cls) ? 'A' : 'O'))
  : B.assignments.filter(a => a.class === cls).map(a => B.subjects.find(s => s.code === a.subject)).filter(Boolean);
const noAccess = () => view('<div class="panel">No classes have been assigned to you yet. Please ask the administrator.</div>');
const picker = (withSubject, withStudent) => `<div class="panel"><div class="row">
  <label>Class<select id="c">${opts(myClasses())}</select></label>
  ${withSubject ? '<label>Subject<select id="s"></select></label>' : ''}
  <label>Term<select id="t">${opts(TERMS, B.settings.term)}</select></label>
  <label>Year<input id="y" value="${esc(B.settings.year)}"></label>
  ${withStudent ? '<label>Student<select id="st"><option value="">All students in class</option></select></label>' : ''}
  <button class="primary" id="load">Load</button></div></div><div id="grid"></div>`;
function fillSubjects(after) { const c = $('#c'), s = $('#s'); const fill = () => { s.innerHTML = opts(subjectsFor(c.value).map(x => [x.code, x.name])); if (after) after(); }; c.onchange = fill; s.onchange = after; fill(); }

const V = {};
/* ---------- marks entry ---------- */
V.marks = () => {
  if (!myClasses().length) return noAccess();
  view(`<div class="panel"><div class="row">
  <label>Class<select id="c">${opts(myClasses())}</select></label><label>Subject<select id="s"></select></label>
  <label>Term<select id="t">${opts(TERMS, B.settings.term)}</select></label><label>Year<input id="y" value="${esc(B.settings.year)}"></label>
  <label id="el">Exam set<select id="e"></select></label>  <button class="primary" id="load">Load</button></div></div><div id="grid"></div>`);
  const sync = () => {
    const sub = B.subjects.find(x => x.code === $('#s').value), A = isA($('#c').value);
    $('#el').hidden = !!(sub && sub.type === 'Grade');
    $('#e').innerHTML = A ? opts([1, 2, 3].slice(0, +B.settings.openSets || 2).map(i => [i, SETLABEL[i]])) : opts([['CW', 'C/W only'], ['EOT', 'EOT only']]);
  };
  fillSubjects(sync); $('#load').onclick = loadGrid;
};
async function loadGrid() {
  const cls = $('#c').value, code = $('#s').value, term = $('#t').value, year = $('#y').value.trim(), A = isA(cls);
  if (!code) return toast('This class has no subject yet', true);
  const sub = B.subjects.find(x => x.code === code), grade = sub.type === 'Grade';
  const papers = +sub.papers || 1, e = $('#e').value, sets = [1, 2, 3].slice(0, +B.settings.openSets || 2), setNo = +e;
  const [sts, mk] = await Promise.all([api('students', {cls}), api('marks', {cls, subject:code, term, year})]);
  const val = {}; mk.forEach(m => val[m.studentId + '|' + m.item] = m.value);
  const stored = (id, s, p) => { let x = val[id + '|S' + s + 'P' + p]; if (x === undefined && p === 1) x = val[id + '|S' + s]; return x; };
  const mine = isAdmin() ? null : B.assignments.filter(x => x.class === cls && x.subject === code);   // which papers this user may enter
  const myPapers = (!mine || mine.some(x => !x.paper)) ? Array.from({length:papers}, (_, i) => i + 1) : mine.map(x => +x.paper).filter(p => p >= 1 && p <= papers).sort();
  const limited = A && myPapers.length < papers;
  const cols = grade ? [['GRADE', 'Grade']] : A ? myPapers.map(p => ['S' + setNo + 'P' + p, 'Paper ' + p]) : [['CW', 'C/W (50%)'], ['EOT', 'EOT (50%)']].filter(c => c[0] === e);
  const cell = (s, c) => {
    const v = val[s.id + '|' + c[0]] ?? (A && c[0] === 'S' + setNo + 'P1' ? val[s.id + '|S' + setNo] : undefined) ?? '';
    return grade ? `<td><select data-i="${c[0]}" data-o="${esc(v)}">${opts(['', 'A', 'B', 'C', 'D', 'E'], v)}</select></td>`
      : `<td><input type="number" min="0" max="100" step="any" data-i="${c[0]}" data-o="${esc(v)}" value="${esc(v)}"></td>`;
  };
  const list = sts.filter(s => takes(s, code));
  const extra = grade ? '' : A ? '<th>Set average</th><th>Subject average</th><th>Grade</th>' : '<th>Average</th><th>Grade</th>';
  const extraTd = grade ? '' : A ? '<td class="a1"></td><td class="a2"></td><td class="g gr"></td>' : '<td class="a2"></td><td class="g gr"></td>';
  $('#grid').innerHTML = `<div class="panel"><h3>${esc(sub.name)} - ${cls}, Term ${term} ${esc(year)}${A && !grade ? ' - ' + SETLABEL[setNo] : ''}</h3>
  ${grade ? '<p class="muted">Project work is graded once for the whole term. Choose a grade, not marks.</p>' : A ? `<p class="muted">${limited ? 'You enter ' + myPapers.map(p => 'Paper ' + p).join(' and ') + ' only; the other papers are entered by other teachers. ' : papers > 1 ? 'Enter each paper. Their average becomes the mark for this set. ' : 'Enter the marks for this set. '}The subject average is the average of the sets.</p>` : ''}
  ${list.length ? '' : '<p class="muted">No students are registered for this subject in this class yet.</p>'}
  <div class="tablewrap"><table class="t"><tr><th>Student</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}${extra}</tr>
  ${list.map(s => `<tr data-id="${s.id}"><td>${esc(s.name)}</td>${cols.map(c => cell(s, c)).join('')}${extraTd}</tr>`).join('')}</table></div>
  <p><button class="primary" id="save">Save</button></p></div>`;
  const preview = tr => {
    if (grade) return;
    const id = tr.dataset.id, inp = {}; tr.querySelectorAll('input').forEach(i => inp[i.dataset.i] = i.value);
    let g;
    if (A) {
      const sa = sets.map(s => { const v = []; for (let p = 1; p <= papers; p++) v.push(s === setNo && ('S' + s + 'P' + p) in inp ? inp['S' + s + 'P' + p] : stored(id, s, p)); return meanOf(v); });
      g = gradeA(sa, sub.type); tr.querySelector('.a1').textContent = f2(sa[setNo - 1]);
    } else g = gradeO('CW' in inp ? inp.CW : val[id + '|CW'], 'EOT' in inp ? inp.EOT : val[id + '|EOT']);
    tr.querySelector('.a2').textContent = f2(g.avg); tr.querySelector('.gr').textContent = g.g || '';
  };
  $('#grid').querySelectorAll('tr[data-id]').forEach(tr => { preview(tr); tr.oninput = () => preview(tr); });
  $('#save').onclick = async () => {
    const entries = [];
    $('#grid').querySelectorAll('tr[data-id]').forEach(tr => tr.querySelectorAll('input,select').forEach(i => {
      if (i.value !== i.dataset.o) entries.push({studentId:tr.dataset.id, subject:code, term, year, item:i.dataset.i, value:i.value});
    }));
    if (!entries.length) return toast('Nothing has changed');
    await api('saveMarks', {entries});
    $('#grid').querySelectorAll('input,select').forEach(i => i.dataset.o = i.value);
    toast('Saved');
  };
}

/* ---------- comments ---------- */
V.comments = () => {
  if (!myClasses().length) return noAccess();
  view(picker(false)); $('#load').onclick = async () => {
    const cls = $('#c').value, term = $('#t').value, year = $('#y').value.trim();
    const [sts, cm] = await Promise.all([api('students', {cls}), api('comments', {cls, term, year})]);
    const c = {}; cm.forEach(x => c[x.studentId] = x);
    $('#grid').innerHTML = `<div class="panel"><h3>Comments - ${cls}, Term ${term} ${esc(year)}</h3><p class="muted">Leave a comment box empty and the system writes one automatically from the student's average.</p><div class="tablewrap"><table class="t">
    <tr><th>Student</th><th>Class teacher's comment</th><th>Head teacher's comment</th></tr>
    ${sts.map(s => { const x = c[s.id] || {}; return `<tr data-id="${s.id}"><td>${esc(s.name)}</td>
      <td><textarea class="ct">${esc(x.classTeacher)}</textarea></td><td><textarea class="ht">${esc(x.head)}</textarea></td></tr>`; }).join('')}
    </table></div><p><button class="primary" id="save">Save comments</button></p></div>`;
    $('#save').onclick = async () => {
      const items = [...$('#grid').querySelectorAll('tr[data-id]')].map(tr => ({studentId:tr.dataset.id, classTeacher:tr.querySelector('.ct').value, head:tr.querySelector('.ht').value}));
      await api('saveComments', {term, year, items}); toast('Comments saved');
    };
  };
};

/* ---------- students ---------- */
const resize = (file, max = 320, q = .85) => new Promise((res, rej) => {
  const img = new Image();
  img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q)); };
  img.onerror = rej; img.src = URL.createObjectURL(file);
});
V.students = () => {
  view(`<div class="panel"><h3>Add students</h3><div class="row"><label>Class<select id="nc">${opts(CLASSES)}</select></label><label>Stream (optional)<input id="ns"></label></div>
  <label>Names, one per line<textarea id="nn" placeholder="One student name per line"></textarea></label><button class="primary" id="addn">Add names</button></div>
  <div class="panel"><div class="row"><label>Show class<select id="fc">${opts(CLASSES.concat("Alumni"))}</select></label></div><div id="list"></div></div>`);
  const list = async () => {
    const cls = $('#fc').value, sts = await api('students', {cls});
    $('#list').innerHTML = `<p class="muted">${sts.length} students</p><div class="tablewrap"><table class="t"><tr><th>Name</th><th>Stream</th><th>Sex</th><th>ID</th><th>Payment code</th><th>Combination</th><th></th></tr>
    ${sts.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.stream)}</td><td>${esc(s.sex)}</td><td>${esc(s.studentId)}</td><td>${esc(s.paymentCode)}</td><td>${esc(s.combination)}</td>
    <td><button data-e="${s.id}">Edit</button> <button class="danger" data-d="${s.id}">Delete</button></td></tr>`).join('')}</table></div>`;
    $('#list').querySelectorAll('[data-e]').forEach(b => b.onclick = () => editStudent(sts.find(s => s.id === b.dataset.e), list));
    $('#list').querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { if (confirm('Delete this student?')) { await api('remove', {table:'Students', id:b.dataset.d}); list(); } });
  };
  $('#fc').onchange = list; list();
  $('#addn').onclick = async () => {
    const names = $('#nn').value.split('\n').filter(x => x.trim());
    if (!names.length) return toast('Type at least one name', true);
    await api('addStudents', {cls:$('#nc').value, stream:$('#ns').value, names}); $('#nn').value = ''; $('#fc').value = $('#nc').value; toast(names.length + ' students added'); list();
  };
};
function editStudent(s, done) {
  const chosen = (s.subjects || '').split(',');
  const isGP = x => x.code === 'S101' || /general|g\/p/i.test(x.name);
  const box = (x, gp) => `<label><input type="checkbox" value="${esc(x.code)}" ${gp || chosen.includes(x.code) ? 'checked' : ''} ${gp ? 'disabled' : ''}>${esc(x.name)}</label>`;
  const checks = cls => {
    const l = B.subjects.filter(x => x.level === (isA(cls) ? 'A' : 'O'));
    if (!isA(cls)) return `<div class="checks">${l.map(x => box(x)).join('')}</div>`;
    return `<b>Principal subjects (choose 3)</b><div class="checks">${l.filter(x => x.type !== 'Subsidiary').map(x => box(x)).join('')}</div>
    <b>Subsidiary subjects (General Paper plus ONE of the others)</b><div class="checks">${l.filter(x => x.type === 'Subsidiary').map(x => box(x, isGP(x))).join('')}</div>`;
  };
  dlg(`<h3>Edit student</h3><form id="sf"><label>Name<input id="f1" value="${esc(s.name)}" required></label>
  <div class="row"><label>Class<select id="f2">${opts(CLASSES.concat('Alumni'), s.class)}</select></label><label>Stream<input id="f3" value="${esc(s.stream)}"></label>
  <label>Sex<select id="f4">${opts(['','M','F'], s.sex)}</select></label></div>
  <div class="row"><label>Student ID<input id="f5" value="${esc(s.studentId)}"></label><label>Payment code<input id="f6" value="${esc(s.paymentCode)}"></label>
  <label>Combination<input id="f7" value="${esc(s.combination)}" placeholder="A-Level only"></label>
  <label>Section (S5-S6)<select id="f8">${opts([['', 'Auto (from subjects)'], 'Biological', 'Physical', 'Arts'], s.section || '')}</select></label></div>
  <p class="muted" id="hint"></p><div id="ck">${checks(s.class)}</div>
  <label>Photo<input type="file" id="ph" accept="image/*"></label><img id="th" class="thumb" hidden>
  <p><button class="primary">Save</button> <button type="button" onclick="closeDlg()">Cancel</button></p></form>`);
  const hint = () => $('#hint').textContent = isA($('#f2').value) ? 'Each S5-S6 student takes 3 principal subjects and 2 subsidiaries: General Paper and either Subsidiary ICT or Subsidiary Mathematics.' : 'Leave all unticked if the student takes every S1-S4 subject, or tick only the subjects taken.';
  $('#ck').onchange = e => {   // only one subsidiary besides General Paper
    const x = B.subjects.find(y => y.code === e.target.value);
    if (e.target.checked && x && x.type === 'Subsidiary' && !isGP(x)) $('#ck').querySelectorAll('input:checked').forEach(i => { const y = B.subjects.find(z => z.code === i.value); if (i !== e.target && y && y.type === 'Subsidiary' && !isGP(y)) i.checked = false; });
  };
  hint(); $('#f2').onchange = () => { $('#ck').innerHTML = checks($('#f2').value); hint(); };
  if (s.photoId) api('getPhoto', {id:s.photoId}).then(d => { if (d) { $('#th').src = d; $('#th').hidden = false; } });
  $('#sf').onsubmit = async e => {
    e.preventDefault();
    const picked = [...$('#ck').querySelectorAll('input:checked')].map(i => i.value);
    const subjects = picked.join(',');
    if (isA($('#f2').value)) {
      const sub = picked.filter(c => (B.subjects.find(y => y.code === c) || {}).type === 'Subsidiary'), pr = picked.length - sub.length;
      if (sub.length !== 2) return toast('Choose General Paper plus ONE other subsidiary (Subsidiary ICT or Subsidiary Mathematics).', true);
      if (pr !== 3 && !confirm('This student has ' + pr + ' principal subjects, normally 3. Save anyway?')) return;
    }
    await api('save', {table:'Students', obj:{id:s.id, name:$('#f1').value.trim(), class:$('#f2').value, stream:$('#f3').value, sex:$('#f4').value, studentId:$('#f5').value, paymentCode:$('#f6').value, combination:$('#f7').value, section:$('#f8').value, subjects}});
    const file = $('#ph').files[0];
    if (file) await api('uploadPhoto', {id:s.id, data:await resize(file)});
    closeDlg(); toast('Student saved'); done();
  };
}

/* ---------- subjects ---------- */
V.subjects = () => {
  view(`<div class="panel"><h3>Subjects</h3><form id="sf" class="row"><label>Code<input id="a1" required></label><label>Name<input id="a2" required></label>
  <label>Level<select id="a3"><option value="O">S1-S4</option><option value="A">S5-S6</option></select></label>
  <label>Type<select id="a4"><option value="">Normal</option><option>Principal</option><option>Subsidiary</option><option value="Grade">Grade only (Project work)</option></select></label><label>Papers (S5-S6, set by you only)<input id="a5" type="number" min="1" max="4" value="1"></label><button class="primary">Save subject</button></form>
  <p class="muted">Saving a code that already exists updates it. Marks stay linked to the code.</p></div>
  <div class="panel tablewrap"><table class="t"><tr><th>Code</th><th>Name</th><th>Level</th><th>Type</th><th>Papers</th><th></th></tr>
  ${B.subjects.map(s => `<tr><td>${esc(s.code)}</td><td>${esc(s.name)}</td><td>${s.level === 'A' ? 'S5-S6' : 'S1-S4'}</td><td>${esc(s.type)}</td><td>${s.level === 'A' ? esc(s.papers || 1) : ''}</td>
  <td><button data-e="${esc(s.code)}">Edit</button> <button class="danger" data-d="${esc(s.code)}">Delete</button></td></tr>`).join('')}</table></div>`);
  $('#sf').onsubmit = async e => { e.preventDefault(); await api('save', {table:'Subjects', obj:{code:$('#a1').value.trim(), name:$('#a2').value.trim(), level:$('#a3').value, type:$('#a4').value, papers:$('#a5').value}}); toast('Subject saved'); refresh(); };
  $('#view').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const s = B.subjects.find(x => x.code === b.dataset.e); $('#a1').value = s.code; $('#a2').value = s.name; $('#a3').value = s.level; $('#a4').value = s.type; $('#a5').value = s.papers || 1; scrollTo(0, 0); });
  $('#view').querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { if (confirm('Delete this subject?')) { await api('remove', {table:'Subjects', id:b.dataset.d}); refresh(); } });
};

/* ---------- users ---------- */
V.users = () => {
  const teachers = B.users.filter(u => u.role !== 'admin');
  view(`<div class="panel"><h3>Users</h3><form id="uf" class="row"><label>Username<input id="u1" required></label><label>Full name<input id="u2" required></label>
  <label>Initials (on reports)<input id="u3" maxlength="6"></label><label>Role<select id="u4"><option value="teacher">Teacher (limited)</option><option value="admin">Administrator (full)</option></select></label>
  <label>Password<input id="u5" placeholder="Blank keeps current"></label><label>Active<select id="u6"><option value="yes">Yes</option><option value="no">No</option></select></label><button class="primary">Save user</button></form></div>
  <div class="panel tablewrap"><table class="t"><tr><th>Username</th><th>Name</th><th>Initials</th><th>Role</th><th>Active</th><th></th></tr>
  ${B.users.map(u => `<tr><td>${esc(u.username)}</td><td>${esc(u.name)}</td><td>${esc(u.initials)}</td><td>${u.role}</td><td>${u.active}</td>
  <td><button data-e="${esc(u.username)}">Edit</button> ${u.username === 'admin' ? '' : `<button class="danger" data-d="${esc(u.username)}">Delete</button>`}</td></tr>`).join('')}</table></div>
  <div class="panel"><h3>What each teacher can enter marks for</h3><div class="row"><label>Teacher<select id="g1">${opts(teachers.map(t => [t.username, t.name]))}</select></label>
  <label>Class<select id="g2">${opts(CLASSES)}</select></label><label>Subject<select id="g3"></select></label><label id="g4l">Paper<select id="g4"></select></label><button class="primary" id="ga">Give access</button></div>
  <div class="tablewrap"><table class="t"><tr><th>Teacher</th><th>Class</th><th>Subject</th><th>Paper</th><th></th></tr>
  ${B.assignments.map(a => `<tr><td>${esc((B.users.find(u => u.username === a.username) || {}).name || a.username)}</td><td>${a.class}</td><td>${esc((B.subjects.find(s => s.code === a.subject) || {}).name || a.subject)}</td><td>${a.paper ? 'Paper ' + esc(a.paper) : isA(a.class) ? 'All papers' : ''}</td><td><button class="danger" data-x="${a.id}">Remove</button></td></tr>`).join('')}</table></div></div>`);
  const fill = () => $('#g3').innerHTML = opts(B.subjects.filter(s => s.level === (isA($('#g2').value) ? 'A' : 'O')).map(s => [s.code, s.name]));
  const fillPaper = () => {   // S5-S6 only: you can give a teacher one paper of a subject
    const sub = B.subjects.find(s => s.code === $('#g3').value), n = sub ? +sub.papers || 1 : 1, A = isA($('#g2').value);
    $('#g4l').hidden = !A || n < 2;
    $('#g4').innerHTML = opts([['', 'All papers']].concat(Array.from({length:n}, (_, i) => [String(i + 1), 'Paper ' + (i + 1) + ' only'])));
  };
  $('#g2').onchange = () => { fill(); fillPaper(); }; $('#g3').onchange = fillPaper; fill(); fillPaper();
  $('#uf').onsubmit = async e => { e.preventDefault(); await api('saveUser', {user:{username:$('#u1').value.trim(), name:$('#u2').value.trim(), initials:$('#u3').value.trim(), role:$('#u4').value, password:$('#u5').value, active:$('#u6').value}}); toast('User saved'); refresh(); };
  $('#view').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const u = B.users.find(x => x.username === b.dataset.e); $('#u1').value = u.username; $('#u2').value = u.name; $('#u3').value = u.initials; $('#u4').value = u.role; $('#u6').value = u.active; $('#u5').value = ''; scrollTo(0, 0); });
  $('#view').querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { if (confirm('Delete this user?')) { await api('deleteUser', {username:b.dataset.d}); refresh(); } });
  $('#ga').onclick = async () => { if (!$('#g1').value) return toast('Create a teacher first', true); await api('save', {table:'Assignments', obj:{username:$('#g1').value, class:$('#g2').value, subject:$('#g3').value, paper:$('#g4l').hidden ? '' : $('#g4').value}}); refresh(); };
  $('#view').querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { await api('remove', {table:'Assignments', id:b.dataset.x}); refresh(); });
};

/* ---------- settings & password ---------- */
const SET = [['school','School name'],['poBox','P.O Box line (S1-S4 reports)'],['poBoxA','P.O Box line (A-Level reports)'],['tel','Telephone line'],['email','Email (A-Level reports)'],['year','Current year'],['term','Current term (I, II or III)'],['nextTerm','Next term begins (text on S1-S4 reports)'],['openSets','A-Level exam sets open (1, 2 or 3)']];
V.settings = () => {
  const teachers = B.users.filter(u => u.role !== 'admin'), S = B.settings, img = k => S[k] ? `<img class="thumb" src="${S[k]}">` : '';
  view(`<div class="panel"><h3>School settings</h3><form id="sf">${SET.map(k => `<label>${k[1]}<input name="${k[0]}" value="${esc(S[k[0]])}"></label>`).join('')}
  <h3>Badge and signatures</h3>
  <label>School badge (faint watermark on every report)<input type="file" id="fb" accept="image/*"></label>${img('badge')}
  <label>Head teacher's name<input name="headName" value="${esc(S.headName)}"></label>
  <label>Head teacher's signature (image)<input type="file" id="fh" accept="image/*"></label>${img('headSign')}
  <h4>Class teachers (name and signature printed on that class's reports)</h4>
  ${CLASSES.map(c => `<div class="row"><label>${c} class teacher<select name="ctUser_${c}"><option value="">-</option>${opts(teachers.map(t => [t.username, t.name]), S['ctUser_' + c])}</select></label><label>Signature image<input type="file" data-c="${c}" accept="image/*"></label>${img('ctSig_' + c)}</div>`).join('')}
  <p><button class="primary">Save settings</button></p></form></div>`);
  $('#sf').onsubmit = async e => {
    e.preventDefault(); const values = {};
    new FormData(e.target).forEach((v, k) => { if (typeof v === 'string') values[k] = v; });
    CLASSES.forEach(c => { const t = teachers.find(x => x.username === values['ctUser_' + c]); values['ctName_' + c] = t ? t.name : ''; });
    const pics = [['badge', $('#fb'), 220], ['headSign', $('#fh'), 260]].concat(CLASSES.map(c => ['ctSig_' + c, $('[data-c="' + c + '"]'), 260]));
    for (const [k, el, max] of pics) if (el.files[0]) values[k] = await resize(el.files[0], max, .75);
    await api('saveSettings', {values}); toast('Settings saved'); refresh();
  };
};
V.newyear = () => {
  const S = B.settings, done = S.promotedYear === S.year, bad = S.term !== 'III' || done;
  view(`<div class="panel"><h3>End of year promotion</h3>
  <p>At the end of Term III this moves every student up one class: S1 to S2, S2 to S3, S3 to S4, S4 to S5 and S5 to S6. S6 students move to <b>Alumni</b> and their marks are kept. It then sets the year to ${+S.year + 1} and the term to I.</p>
  <ul><li>Download the spreadsheet first as a backup (Spreadsheet tab).</li><li>S4 students moving to S5 need their combination and subjects set in the Students tab. Delete any who are not continuing.</li><li>Update teacher access in the Users tab for the new year.</li></ul>
  ${S.term !== 'III' ? `<p class="err">The current term is ${esc(S.term)}. Promotion is only allowed in Term III. Change the term in Settings.</p>` : done ? `<p class="err">Students were already promoted for ${esc(S.year)}.</p>` : ''}
  <button class="primary" id="pm" ${bad ? 'disabled' : ''}>Promote all students</button></div>`);
  $('#pm').onclick = async () => {
    if (!confirm('Move every student up one class and start ' + (+S.year + 1) + '? This cannot be undone.')) return;
    const r = await api('promote'); toast('Done. Now in ' + r.year + ', Term I'); refresh();
  };
};
V.sheet = () => {
  const base = 'https://docs.google.com/spreadsheets/d/' + B.sheetId;
  view(`<div class="panel"><h3>Spreadsheet</h3><p class="muted">Every mark is saved in your Google Sheet. Log in to the Google account that owns it.</p>
  <p><a class="btn primary" href="${B.sheetUrl}" target="_blank" rel="noopener">Open spreadsheet</a> <a class="btn" href="${base}/export?format=xlsx" target="_blank" rel="noopener">Download Excel (.xlsx)</a></p></div>
  <div class="panel"><h3>Summary sheets for pinning</h3><p class="muted">Builds three sheets for every class that has students: for example <b>S1 Set 1</b>, <b>S1 Set 2</b> and <b>S1 Average</b> (S1-S4 columns use subject codes such as ENG). S5 and S6 get their own sheets for each section, for example <b>S5 Biological Set 1</b>, <b>S5 Physical Average</b> and <b>S5 Arts Set 2</b>, with full subject names. Print or pin them so learners can check their marks and report mistakes. For S1-S4, Set 1 is C/W and Set 2 is EOT. For S5-S6, they are Beginning and Mid-term. Building again replaces these sheets, so download first if you want to keep a term's copy.</p>
  <div class="row"><label>Term<select id="t">${opts(TERMS, B.settings.term)}</select></label><label>Year<input id="y" value="${esc(B.settings.year)}"></label><button class="primary" id="b">Build summary sheets</button></div><div id="res"></div></div>`);
  $('#b').onclick = async () => {
    const r = await api('exportSheets', {term:$('#t').value, year:$('#y').value.trim()});
    $('#res').innerHTML = '<p class="muted">Sheets are ready:</p>' + r.sheets.map(s => `<p><b>${s.name}</b>: <a class="btn" target="_blank" rel="noopener" href="${base}/edit#gid=${s.gid}">Open</a> <a class="btn" target="_blank" rel="noopener" href="${base}/export?format=pdf&gid=${s.gid}&portrait=false&size=A4&fitw=true">Download PDF</a></p>`).join('');
  };
};

V.password = () => {
  view(`<div class="panel"><h3>Change password</h3><form id="pf"><label>Current password<input id="p1" type="password" required></label><label>New password<input id="p2" type="password" minlength="6" required></label><button class="primary">Change password</button></form></div>`);
  $('#pf').onsubmit = async e => { e.preventDefault(); await api('changePassword', {old:$('#p1').value, password:$('#p2').value}); toast('Password changed'); $('#pf').reset(); };
};

/* ---------- reports ---------- */
V.reports = () => {
  view(`<div class="panel"><div class="row" style="align-items:center"><img id="bth" class="thumb" src="${B.settings.badge || 'badge.jpg'}" alt="" onerror="this.style.visibility='hidden'">
  <div><b>School badge</b><div class="muted" id="bmsg">Prints in the top-left corner of every report and as a faint watermark.</div></div>
  <label>Upload or change badge<input type="file" id="bf" accept="image/*"></label></div></div>` + picker(false, true).replace('Load</button>', 'Generate reports</button>'));
  $('#bf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const data = await resize(f, 220, .8);
    await api('saveSettings', {values:{badge:data}}); B.settings.badge = data;
    $('#bth').src = data; $('#bth').style.visibility = 'visible'; toast('Badge saved. Generate the reports again to see it.');
  };
  let D = null;
  const loadStudents = async () => { const s = await api('students', {cls:$('#c').value}); $('#st').innerHTML = '<option value="">All students in class</option>' + opts(s.map(x => [x.id, x.name])); };
  $('#c').onchange = loadStudents; loadStudents();
  $('#load').onclick = async () => {
    const cls = $('#c').value, term = $('#t').value, year = $('#y').value.trim(), one = $('#st').value;
    D = await api('reportData', {cls, term, year}); D.term = term; D.year = year;
    const list = D.students.filter(s => !one || s.id === one);
    $('#grid').innerHTML = `<div class="panel noprint"><button class="primary" id="dl">Download PDF</button> ${list.length > 1 ? '<button id="dls">Download each student separately</button> ' : ''}<button id="pr">Print</button> <span class="muted">${list.length} report(s)</span></div>` + list.map(s => isA(cls) ? reportA(D, s) : reportO(D, s)).join('');
    $('#pr').onclick = () => window.print();
    $('#grid').querySelectorAll('.report').forEach(r => fit(r, 1040, 733));
    const nodes = [...$('#grid').querySelectorAll('.report')], tag = `Term ${term} ${year}`;
    $('#dl').onclick = () => makePdf(nodes, (one ? `${list[0].name} - ${cls} ${tag}` : `${cls} Reports ${tag}`) + '.pdf');
    if ($('#dls')) $('#dls').onclick = async () => { for (let i = 0; i < nodes.length; i++) await makePdf([nodes[i]], `${list[i].name} - ${cls} ${tag}.pdf`, true); toast('All reports downloaded'); };
  };
};
function fit(r, target, width) {   // choose one row height for all tables so the content fills the page
  const old = r.getAttribute('style') || '';
  r.style.minHeight = '0'; r.style.width = width + 'px'; r.style.maxWidth = 'none'; r.style.setProperty('--rh', '20px');
  const rows = r.querySelectorAll('tr').length, nat = r.offsetHeight;
  const rh = Math.max(20, Math.min(40, 20 + (target - nat) / rows));
  r.setAttribute('style', old); r.style.setProperty('--rh', rh.toFixed(2) + 'px');
}
async function makePdf(nodes, filename, quiet) {
  if (!window.html2canvas || !window.jspdf) return toast('PDF tools did not load. Check your internet and refresh.', true);
  const doc = new window.jspdf.jsPDF({unit:'mm', format:'a4'}), box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px'; document.body.appendChild(box);
  try {
    for (let i = 0; i < nodes.length; i++) {
      if (!quiet) toast(`Preparing page ${i + 1} of ${nodes.length}...`);
      const c = nodes[i].cloneNode(true); c.style.cssText = 'width:794px;max-width:none;min-height:1150px;margin:0';
      box.innerHTML = ''; box.appendChild(c);
      await Promise.all([...c.querySelectorAll('img')].map(im => im.complete ? 1 : new Promise(r => { im.onload = im.onerror = r; })));
      fit(c, 1136, 794);
      const cv = await html2canvas(c, {scale:2, backgroundColor:'#fff', useCORS:true});
      let w = 194, h = cv.height * w / cv.width; if (h > 281) { w = w * 281 / h; h = 281; }
      if (i) doc.addPage();
      doc.addImage(cv.toDataURL('image/jpeg', .92), 'JPEG', (210 - w) / 2, 8, w, h);
    }
    doc.save(filename); if (!quiet) toast('PDF downloaded');
  } catch (e) { toast('Could not create the PDF: ' + e.message, true); }
  finally { box.remove(); }
}
const photoEl = (D, st, cls) => D.photos[st.id] ? `<img class="${cls}" src="${D.photos[st.id]}">` : `<div class="${cls}">PHOTO</div>`;
const head = (D, st, A) => `<img class="wm mul" src="${D.settings.badge || 'badge.jpg'}" onerror="this.style.display='none'"><img class="logo" src="${D.settings.badge || 'badge.jpg'}" onerror="this.style.display='none'">
  <div class="rh${A ? ' ra' : ''}"><h2>${esc(D.settings.school)}</h2><div>${esc(A ? (D.settings.poBoxA || 'P.O BOX 27736 KAMPALA') : D.settings.poBox)}</div><div>TEL: ${esc(D.settings.tel)}</div><div>${esc(D.settings.email)}</div></div>
  ${A ? '' : photoEl(D, st, 'photo')}`;
const CT = {A:'Excellent performance. Keep up this extraordinary standard.',B:'Very good work. Keep aiming even higher.',C:'A satisfactory performance. With more effort you can do better.',D:'A basic performance. Work harder and seek help in your weak subjects.',E:'Performance is below expectation. Much more effort is needed.'};
const HT = {A:'Outstanding results. The school is proud of you.',B:'Good results. Keep working hard.',C:'Fair results. There is room for improvement.',D:'Improve your study habits to achieve better results.',E:'Serious improvement is needed. Seek guidance from your teachers.'};
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const levelO = a => { if (a == null) return ''; const s = r1(a * 3 / 100); return s >= 2.4 ? 'A' : s >= 2.1 ? 'B' : s >= 1.5 ? 'C' : s >= 1.2 ? 'D' : 'E'; };
const levelA = a => a == null ? '' : a >= 80 ? 'A' : a >= 70 ? 'B' : a >= 50 ? 'C' : a >= 40 ? 'D' : 'E';
const sig = (img, name) => `<span class="sg">${img ? `<img class="mul" src="${img}">` : ''}<small>${esc(name)}</small></span>`;
const comments = (D, st, cm, lvl) => `<div class="cm"><b>Class teacher's comment:</b><i>${esc(cm.classTeacher || (lvl ? CT[lvl] : ''))}</i><b>Signature:</b>${sig(D.settings['ctSig_' + st.class], D.settings['ctName_' + st.class])}</div>
  <div class="cm"><b>Head teacher's comment:</b><i>${esc(cm.head || (lvl ? HT[lvl] : ''))}</i><b>Signature:</b>${sig(D.settings.headSign, D.settings.headName)}</div>`;
const achieve = `<table class="small achv"><tr><th>GRADE</th><th>ACHIEVEMENT LEVEL</th><th>DESCRIPTOR</th></tr>
  <tr><td>A</td><td>Exceptional</td><td class="l">Demonstrates an extraordinary level of competency.</td></tr><tr><td>B</td><td>Outstanding</td><td class="l">Demonstrates a high level of competency.</td></tr>
  <tr><td>C</td><td>Satisfactory</td><td class="l">Demonstrates an adequate level of competency.</td></tr><tr><td>D</td><td>Basic</td><td class="l">Demonstrates a minimum level of competency.</td></tr>
  <tr><td>E</td><td>Elementary</td><td class="l">Demonstrates below the basic level of competency.</td></tr></table>`;
const gradeRows = [['Exceptional','A','80 - 100',5],['Outstanding','B','70 - 79',4],['Satisfactory','C','50 - 69',3],['Basic','D','40 - 49',2],['Elementary','E','0 - 39',1]];
function reportO(D, st) {
  const mk = {}; D.marks.filter(m => m.studentId === st.id).forEach(m => mk[m.subject + '|' + m.item] = m.value);
  const cm = D.comments.find(c => c.studentId === st.id) || {}, avgs = [];
  const list = D.subjects.filter(x => x.level === 'O' && x.type !== 'Grade' && takes(st, x.code));
  const gsub = D.subjects.filter(x => x.level === 'O' && x.type === 'Grade' && takes(st, x.code));
  const proj = gsub.length ? gsub.map(x => `${esc(x.name)}: ${esc(mk[x.code + '|GRADE'] || '')}`).join(' &nbsp; ') : `PROJECT WORK: ${esc(cm.project)}`;
  const body = list.map(x => {
    const g = gradeO(mk[x.code + '|CW'], mk[x.code + '|EOT']); if (g.avg != null) avgs.push(g.avg);
    return `<tr><td class="l">${esc(x.name)}</td><td>${f2(g.cw)}</td><td>${f2(g.eot)}</td><td>${f2(g.avg)}</td><td>${g.score == null ? '' : g.score.toFixed(1)}</td><td>${g.g || ''}</td><td>${g.d || ''}</td><td>${esc(D.initials[x.code] || '')}</td></tr>`;
  }).join('');
  const rh = Math.max(20, Math.min(34, Math.floor(724 / (list.length + 1 + 10))));
  const title = D.term === 'III' ? `END OF YEAR ASSESSMENT RESULTS ${esc(D.year)}` : `LEARNER'S CONTINUOUS ASSESSMENT RESULTS FOR TERM ${D.term} ${esc(D.year)}`;
  return `<div class="report ol" style="--rh:${rh}px"><div class="g">${head(D, st)}<div class="title">${title}</div>
  <table class="info"><tr><td>NAME: ${esc(st.name)}</td><td>CLASS: ${esc(st.class)} ${esc(st.stream)}</td><td>TERM: ${D.term}</td></tr>
  <tr><td colspan="3">FEES PAYMENT CODE: ${esc(st.paymentCode)}</td></tr></table></div>
  <div class="g"><table class="mo"><tr><th class="l">SUBJECT</th><th>C/W (50%)</th><th>EOT (50%)</th><th>AVERAGE (100%)</th><th>SCORE (X/3)</th><th>GRADE</th><th>DESCRIPTOR</th><th>INITIALS</th></tr>${body}</table></div>
  <div class="g"><p><b><i>${proj}</i></b></p>
  <table class="small"><tr><th>0.0 - 1.1</th><th>1.2 - 1.4</th><th>1.5 - 2.0</th><th>2.1 - 2.3</th><th>2.4 - 3.0</th></tr><tr><td>E</td><td>D</td><td>C</td><td>B</td><td>A</td></tr></table>
  <div class="gh">GRADING SCALE</div>${achieve}</div>
  <div class="g">${comments(D, st, cm, levelO(mean(avgs)))}</div>
  <div class="g nt">Next Term Begins On: ${esc(D.settings.nextTerm)}</div></div>`;
}
function reportA(D, st) {
  const mk = {}; D.marks.filter(m => m.studentId === st.id).forEach(m => mk[m.subject + '|' + m.item] = m.value);
  const cm = D.comments.find(c => c.studentId === st.id) || {}, n = +D.settings.openSets || 2, sets = ['S1','S2','S3'].slice(0, n), avgs = [];
  const codes = (st.subjects || '').split(',').filter(Boolean);
  const subs = codes.map(c => D.subjects.find(x => x.code === c)).filter(Boolean).sort((a, b) => (a.type === 'Subsidiary') - (b.type === 'Subsidiary'));
  let total = 0;
  const body = subs.map(x => {
    const pap = +x.papers || 1, sa = [1, 2, 3].slice(0, n).map(s => setAvg(mk, x.code, s, pap)), g = gradeA(sa, x.type); total += g.p || 0; if (g.avg != null && x.type !== 'Subsidiary') avgs.push(g.avg);
    const rs = `rowspan="${n}"`;
    return sets.map((i, k) => `<tr>${k ? '' : `<td ${rs}><b>${esc(x.code)}</b></td><td ${rs} class="l">${esc(x.name)}</td>`}<td>${k + 1}</td><td>${f2(sa[k])}</td>${k ? '' : `<td ${rs}>${f2(g.avg)}</td><td ${rs}>${g.g || ''}</td><td ${rs}>${g.p ?? ''}</td><td ${rs}>${g.d || ''}</td><td ${rs}>${esc(D.initials[x.code] || '')}</td>`}</tr>`).join('');
  }).join('');
  const rh = Math.max(20, Math.min(34, Math.floor(792 / (subs.length * n + 1 + 16))));
  const lvl = levelA(mean(avgs)), S = D.settings, k = st.class;
  const title = D.term === 'III' ? `A-LEVEL END OF YEAR ASSESSMENT RESULTS ${esc(D.year)}.` : `A-LEVEL TERM ${D.term} ASSESSMENT RESULTS ${esc(D.year)}`;
  const prom = D.term === 'III' && k === 'S5' ? '<p class="prom">PROMOTED TO: SENIOR SIX</p>' : '';
  return `<div class="report" style="--rh:${rh}px"><div class="g">${head(D, st, true)}
  <div class="arow"><table class="info"><tr><td>NAME: ${esc(st.name)}</td><td>SEX: ${esc(st.sex)}</td></tr><tr><td>CLASS: ${esc(k)} ${esc(st.stream)}</td><td>TERM: ${D.term}</td></tr>
  <tr><td>COMBINATION: ${esc(st.combination)}</td><td>TOTAL POINTS: ${total}</td></tr>
  <tr><td colspan="2">FEES PAYMENT CODE: ${esc(st.paymentCode)}</td></tr></table>${photoEl(D, st, 'aphoto')}</div>
  <div class="title">${title}</div></div>
  <div class="g"><table><tr><th>SUBJECT CODE</th><th>SUBJECT NAME</th><th>PAPER</th><th>SCORE</th><th>AVG</th><th>GRADE</th><th>POINTS</th><th>DESCRIPTOR</th><th>INITIAL</th></tr>${body}</table></div>
  <div class="g"><div class="gh">GRADING SCALE</div><table class="small achA"><tr><th>ACHIEVEMENT LEVEL</th><th>GRADE</th><th>RANGE (%)</th><th>GRADE WEIGHT</th><th>DESCRIPTOR</th></tr>
  ${gradeRows.map(r => `<tr><td><b>${r[0]}</b></td><td><b>${r[1]}</b></td><td>${r[2]}</td><td>${r[3]}</td><td class="l">Demonstrates ${['an extraordinary','a high','an adequate','a minimum','below the basic'][r[3] === 5 ? 0 : 5 - r[3]]} level of competency.</td></tr>`).join('')}
  <tr><td colspan="5" class="l">Subsidiary subjects: P (Pass) 50 - 100 = 1 point, F (Fail) below 50 = 0 points.</td></tr></table></div>
  <div class="g">${prom}<table class="ctab"><tr><td><b>CLASS TEACHER'S COMMENT:</b> <i>${esc(cm.classTeacher || (lvl ? CT[lvl] : ''))}</i></td><td>Signature: ${sig(S['ctSig_' + k], S['ctName_' + k])}</td></tr>
  <tr><td><b>HEAD TEACHER'S COMMENT:</b> <i>${esc(cm.head || (lvl ? HT[lvl] : ''))}</i></td><td>Signature: ${sig(S.headSign, S.headName)}</td></tr></table></div>
  <div class="g nt">Next term begins on: ${esc(S.nextTerm)}</div></div>`;
}

start();
