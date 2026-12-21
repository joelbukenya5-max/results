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
function gradeO(cw, eot) {           // S1-S4: C/W 50% + EOT 50%, score out of 3
  cw = num(cw); eot = num(eot);
  if (cw === null || eot === null) return {cw, eot};
  const avg = (cw + eot) / 2, score = r1(avg * 3 / 100);
  const g = score >= 2.4 ? 'A' : score >= 2.1 ? 'B' : score >= 1.5 ? 'C' : score >= 1.2 ? 'D' : 'E';
  return {cw, eot, avg, score, g, d:DESC[g]};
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
const MENU = [['marks','Enter marks'],['comments','Comments'],['students','Students',1],['subjects','Subjects',1],['users','Users',1],['reports','Reports',1],['settings','Settings',1],['password','Password']];
function go(v) {
  cur = v;
  $('#nav').innerHTML = MENU.filter(m => !m[2] || B.user.role === 'admin').map(m => `<button data-v="${m[0]}" class="${m[0] === v ? 'on' : ''}">${m[1]}</button>`).join('');
  $('#nav').querySelectorAll('button').forEach(b => b.onclick = () => go(b.dataset.v));
  V[v]();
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
function fillSubjects() { const c = $('#c'), s = $('#s'); const fill = () => s.innerHTML = opts(subjectsFor(c.value).map(x => [x.code, x.name])); c.onchange = fill; fill(); }

const V = {};
/* ---------- marks entry ---------- */
V.marks = () => {
  if (!myClasses().length) return noAccess();
  view(picker(true)); fillSubjects(); $('#load').onclick = loadGrid;
};
async function loadGrid() {
  const cls = $('#c').value, code = $('#s').value, term = $('#t').value, year = $('#y').value.trim();
  if (!code) return toast('This class has no subject yet', true);
  const [sts, mk] = await Promise.all([api('students', {cls}), api('marks', {cls, subject:code, term, year})]);
  const sub = B.subjects.find(x => x.code === code), A = isA(cls);
  const items = A ? ['S1','S2','S3'].slice(0, +B.settings.openSets || 2) : ['CW','EOT'];
  const label = {S1:'Beginning of term',S2:'Mid-term',S3:'End of term',CW:'C/W (50%)',EOT:'EOT (50%)'};
  const val = {}; mk.forEach(m => val[m.studentId + '|' + m.item] = m.value);
  const list = sts.filter(s => takes(s, code));
  $('#grid').innerHTML = `<div class="panel"><h3>${esc(sub.name)} - ${cls}, Term ${term} ${esc(year)}</h3>
  ${list.length ? '' : '<p class="muted">No students are registered for this subject in this class yet.</p>'}
  <div class="tablewrap"><table class="t"><tr><th>Student</th>${items.map(i => `<th>${label[i]}</th>`).join('')}<th>Average</th><th>Grade</th></tr>
  ${list.map(s => `<tr data-id="${s.id}"><td>${esc(s.name)}</td>${items.map(i => { const v = val[s.id + '|' + i] ?? ''; return `<td><input type="number" min="0" max="100" step="any" data-i="${i}" data-o="${esc(v)}" value="${esc(v)}"></td>`; }).join('')}<td class="av"></td><td class="g gr"></td></tr>`).join('')}
  </table></div><p><button class="primary" id="save">Save marks</button></p></div>`;
  const preview = tr => {
    const v = [...tr.querySelectorAll('input')].map(i => i.value);
    const g = A ? gradeA(v, sub.type) : gradeO(v[0], v[1]);
    tr.querySelector('.av').textContent = f2(g.avg); tr.querySelector('.gr').textContent = g.g || '';
  };
  $('#grid').querySelectorAll('tr[data-id]').forEach(tr => { preview(tr); tr.oninput = () => preview(tr); });
  $('#save').onclick = async () => {
    const entries = [];
    $('#grid').querySelectorAll('tr[data-id]').forEach(tr => tr.querySelectorAll('input').forEach(i => {
      if (i.value !== i.dataset.o) entries.push({studentId:tr.dataset.id, subject:code, term, year, item:i.dataset.i, value:i.value});
    }));
    if (!entries.length) return toast('Nothing has changed');
    await api('saveMarks', {entries});
    $('#grid').querySelectorAll('input').forEach(i => i.dataset.o = i.value);
    toast('Marks saved');
  };
}

/* ---------- comments ---------- */
V.comments = () => {
  if (!myClasses().length) return noAccess();
  view(picker(false)); $('#load').onclick = async () => {
    const cls = $('#c').value, term = $('#t').value, year = $('#y').value.trim();
    const [sts, cm] = await Promise.all([api('students', {cls}), api('comments', {cls, term, year})]);
    const c = {}; cm.forEach(x => c[x.studentId] = x);
    $('#grid').innerHTML = `<div class="panel"><h3>Comments - ${cls}, Term ${term} ${esc(year)}</h3><div class="tablewrap"><table class="t">
    <tr><th>Student</th>${isA(cls) ? '' : '<th>Project work</th>'}<th>Class teacher's comment</th><th>Head teacher's comment</th></tr>
    ${sts.map(s => { const x = c[s.id] || {}; return `<tr data-id="${s.id}"><td>${esc(s.name)}</td>${isA(cls) ? '' : `<td><input class="p" value="${esc(x.project)}" style="width:70px"></td>`}
      <td><textarea class="ct">${esc(x.classTeacher)}</textarea></td><td><textarea class="ht">${esc(x.head)}</textarea></td></tr>`; }).join('')}
    </table></div><p><button class="primary" id="save">Save comments</button></p></div>`;
    $('#save').onclick = async () => {
      const items = [...$('#grid').querySelectorAll('tr[data-id]')].map(tr => ({studentId:tr.dataset.id, project:tr.querySelector('.p')?.value || '', classTeacher:tr.querySelector('.ct').value, head:tr.querySelector('.ht').value}));
      await api('saveComments', {term, year, items}); toast('Comments saved');
    };
  };
};

/* ---------- students ---------- */
const resize = (file, max = 320) => new Promise((res, rej) => {
  const img = new Image();
  img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .85)); };
  img.onerror = rej; img.src = URL.createObjectURL(file);
});
V.students = () => {
  view(`<div class="panel"><h3>Add students</h3><div class="row"><label>Class<select id="nc">${opts(CLASSES)}</select></label><label>Stream (optional)<input id="ns"></label></div>
  <label>Names, one per line<textarea id="nn" placeholder="One student name per line"></textarea></label><button class="primary" id="addn">Add names</button></div>
  <div class="panel"><div class="row"><label>Show class<select id="fc">${opts(CLASSES)}</select></label></div><div id="list"></div></div>`);
  const list = async () => {
    const cls = $('#fc').value, sts = await api('students', {cls});
    $('#list').innerHTML = `<p class="muted">${sts.length} students</p><div class="tablewrap"><table class="t"><tr><th>Name</th><th>Stream</th><th>Sex</th><th>ID</th><th>Combination</th><th></th></tr>
    ${sts.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.stream)}</td><td>${esc(s.sex)}</td><td>${esc(s.studentId)}</td><td>${esc(s.combination)}</td>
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
  const checks = cls => B.subjects.filter(x => x.level === (isA(cls) ? 'A' : 'O')).map(x => `<label><input type="checkbox" value="${esc(x.code)}" ${chosen.includes(x.code) ? 'checked' : ''}>${esc(x.name)}${x.type ? ' (' + x.type + ')' : ''}</label>`).join('');
  dlg(`<h3>Edit student</h3><form id="sf"><label>Name<input id="f1" value="${esc(s.name)}" required></label>
  <div class="row"><label>Class<select id="f2">${opts(CLASSES, s.class)}</select></label><label>Stream<input id="f3" value="${esc(s.stream)}"></label>
  <label>Sex<select id="f4">${opts(['','M','F'], s.sex)}</select></label></div>
  <div class="row"><label>Student ID<input id="f5" value="${esc(s.studentId)}"></label><label>Payment code<input id="f6" value="${esc(s.paymentCode)}"></label>
  <label>Combination<input id="f7" value="${esc(s.combination)}" placeholder="A-Level only"></label></div>
  <p class="muted" id="hint"></p><div class="checks" id="ck">${checks(s.class)}</div>
  <label>Photo<input type="file" id="ph" accept="image/*"></label><img id="th" class="thumb" hidden>
  <p><button class="primary">Save</button> <button type="button" onclick="closeDlg()">Cancel</button></p></form>`);
  const hint = () => $('#hint').textContent = isA($('#f2').value) ? 'Tick the subjects this student takes (3 principal and the subsidiary ones).' : 'Leave all unticked if the student takes every S1-S4 subject, or tick only the subjects taken.';
  hint(); $('#f2').onchange = () => { $('#ck').innerHTML = checks($('#f2').value); hint(); };
  if (s.photoId) api('getPhoto', {id:s.photoId}).then(d => { if (d) { $('#th').src = d; $('#th').hidden = false; } });
  $('#sf').onsubmit = async e => {
    e.preventDefault();
    const subjects = [...$('#ck').querySelectorAll('input:checked')].map(i => i.value).join(',');
    await api('save', {table:'Students', obj:{id:s.id, name:$('#f1').value.trim(), class:$('#f2').value, stream:$('#f3').value, sex:$('#f4').value, studentId:$('#f5').value, paymentCode:$('#f6').value, combination:$('#f7').value, subjects}});
    const file = $('#ph').files[0];
    if (file) await api('uploadPhoto', {id:s.id, data:await resize(file)});
    closeDlg(); toast('Student saved'); done();
  };
}

/* ---------- subjects ---------- */
V.subjects = () => {
  view(`<div class="panel"><h3>Subjects</h3><form id="sf" class="row"><label>Code<input id="a1" required></label><label>Name<input id="a2" required></label>
  <label>Level<select id="a3"><option value="O">S1-S4</option><option value="A">S5-S6</option></select></label>
  <label>Type (S5-S6)<select id="a4"><option value="">-</option><option>Principal</option><option>Subsidiary</option></select></label><button class="primary">Save subject</button></form>
  <p class="muted">Saving a code that already exists updates it. Marks stay linked to the code.</p></div>
  <div class="panel tablewrap"><table class="t"><tr><th>Code</th><th>Name</th><th>Level</th><th>Type</th><th></th></tr>
  ${B.subjects.map(s => `<tr><td>${esc(s.code)}</td><td>${esc(s.name)}</td><td>${s.level === 'A' ? 'S5-S6' : 'S1-S4'}</td><td>${esc(s.type)}</td>
  <td><button data-e="${esc(s.code)}">Edit</button> <button class="danger" data-d="${esc(s.code)}">Delete</button></td></tr>`).join('')}</table></div>`);
  $('#sf').onsubmit = async e => { e.preventDefault(); await api('save', {table:'Subjects', obj:{code:$('#a1').value.trim(), name:$('#a2').value.trim(), level:$('#a3').value, type:$('#a4').value}}); toast('Subject saved'); refresh(); };
  $('#view').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const s = B.subjects.find(x => x.code === b.dataset.e); $('#a1').value = s.code; $('#a2').value = s.name; $('#a3').value = s.level; $('#a4').value = s.type; scrollTo(0, 0); });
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
  <label>Class<select id="g2">${opts(CLASSES)}</select></label><label>Subject<select id="g3"></select></label><button class="primary" id="ga">Give access</button></div>
  <div class="tablewrap"><table class="t"><tr><th>Teacher</th><th>Class</th><th>Subject</th><th></th></tr>
  ${B.assignments.map(a => `<tr><td>${esc((B.users.find(u => u.username === a.username) || {}).name || a.username)}</td><td>${a.class}</td><td>${esc((B.subjects.find(s => s.code === a.subject) || {}).name || a.subject)}</td><td><button class="danger" data-x="${a.id}">Remove</button></td></tr>`).join('')}</table></div></div>`);
  const fill = () => $('#g3').innerHTML = opts(B.subjects.filter(s => s.level === (isA($('#g2').value) ? 'A' : 'O')).map(s => [s.code, s.name]));
  $('#g2').onchange = fill; fill();
  $('#uf').onsubmit = async e => { e.preventDefault(); await api('saveUser', {user:{username:$('#u1').value.trim(), name:$('#u2').value.trim(), initials:$('#u3').value.trim(), role:$('#u4').value, password:$('#u5').value, active:$('#u6').value}}); toast('User saved'); refresh(); };
  $('#view').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const u = B.users.find(x => x.username === b.dataset.e); $('#u1').value = u.username; $('#u2').value = u.name; $('#u3').value = u.initials; $('#u4').value = u.role; $('#u6').value = u.active; $('#u5').value = ''; scrollTo(0, 0); });
  $('#view').querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { if (confirm('Delete this user?')) { await api('deleteUser', {username:b.dataset.d}); refresh(); } });
  $('#ga').onclick = async () => { if (!$('#g1').value) return toast('Create a teacher first', true); await api('save', {table:'Assignments', obj:{username:$('#g1').value, class:$('#g2').value, subject:$('#g3').value}}); refresh(); };
  $('#view').querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { await api('remove', {table:'Assignments', id:b.dataset.x}); refresh(); });
};

/* ---------- settings & password ---------- */
const SET = [['school','School name'],['poBox','P.O Box line'],['tel','Telephone line'],['email','Email (A-Level reports)'],['year','Current year'],['term','Current term (I, II or III)'],['nextTerm','Next term begins (text on S1-S4 reports)'],['openSets','A-Level exam sets open (1, 2 or 3)']];
V.settings = () => {
  view(`<div class="panel"><h3>School settings</h3><form id="sf">${SET.map(k => `<label>${k[1]}<input name="${k[0]}" value="${esc(B.settings[k[0]])}"></label>`).join('')}<button class="primary">Save settings</button></form></div>`);
  $('#sf').onsubmit = async e => { e.preventDefault(); const values = {}; new FormData(e.target).forEach((v, k) => values[k] = v); await api('saveSettings', {values}); toast('Settings saved'); refresh(); };
};
V.password = () => {
  view(`<div class="panel"><h3>Change password</h3><form id="pf"><label>Current password<input id="p1" type="password" required></label><label>New password<input id="p2" type="password" minlength="6" required></label><button class="primary">Change password</button></form></div>`);
  $('#pf').onsubmit = async e => { e.preventDefault(); await api('changePassword', {old:$('#p1').value, password:$('#p2').value}); toast('Password changed'); $('#pf').reset(); };
};

/* ---------- reports ---------- */
V.reports = () => {
  view(picker(false, true).replace('Load</button>', 'Generate reports</button>'));
  let D = null;
  const loadStudents = async () => { const s = await api('students', {cls:$('#c').value}); $('#st').innerHTML = '<option value="">All students in class</option>' + opts(s.map(x => [x.id, x.name])); };
  $('#c').onchange = loadStudents; loadStudents();
  $('#load').onclick = async () => {
    const cls = $('#c').value, term = $('#t').value, year = $('#y').value.trim(), one = $('#st').value;
    D = await api('reportData', {cls, term, year}); D.term = term; D.year = year;
    const list = D.students.filter(s => !one || s.id === one);
    $('#grid').innerHTML = `<div class="panel noprint"><button class="primary" id="pr">Print / Save as PDF</button> <span class="muted">${list.length} report(s). In the print window choose "Save as PDF" as the printer.</span></div>` + list.map(s => isA(cls) ? reportA(D, s) : reportO(D, s)).join('');
    $('#pr').onclick = () => window.print();
  };
};
const head = (D, st, wide) => `<div class="rh"><h2>${esc(D.settings.school)}</h2><div>${esc(D.settings.poBox)}</div><div>TEL: ${esc(D.settings.tel)}</div>${wide ? `<div>${esc(D.settings.email)}</div>` : ''}</div>
  ${D.photos[st.id] ? `<img class="photo" src="${D.photos[st.id]}">` : '<div class="photo">PHOTO</div>'}`;
const comments = (cm, A) => `<div class="cm"><b>Class teacher's comment:</b><i>${esc(cm.classTeacher)}</i><b>Signature:</b><i style="max-width:120px"></i></div>
  <div class="cm"><b>Head teacher's comment:</b><i>${esc(cm.head)}</i><b>Signature:</b><i style="max-width:120px"></i></div>`;
const achieve = `<table class="small"><tr><th>GRADE</th><th>ACHIEVEMENT LEVEL</th><th>DESCRIPTOR</th></tr>
  <tr><td>A</td><td>Exceptional</td><td class="l">Demonstrates an extraordinary level of competency.</td></tr><tr><td>B</td><td>Outstanding</td><td class="l">Demonstrates a high level of competency.</td></tr>
  <tr><td>C</td><td>Satisfactory</td><td class="l">Demonstrates an adequate level of competency.</td></tr><tr><td>D</td><td>Basic</td><td class="l">Demonstrates a minimum level of competency.</td></tr>
  <tr><td>E</td><td>Elementary</td><td class="l">Demonstrates below the basic level of competency.</td></tr></table>`;
function reportO(D, st) {
  const mk = {}; D.marks.filter(m => m.studentId === st.id).forEach(m => mk[m.subject + '|' + m.item] = m.value);
  const cm = D.comments.find(c => c.studentId === st.id) || {};
  const body = D.subjects.filter(x => x.level === 'O' && takes(st, x.code)).map(x => {
    const g = gradeO(mk[x.code + '|CW'], mk[x.code + '|EOT']);
    return `<tr><td class="l">${esc(x.name)}</td><td>${f2(g.cw)}</td><td>${f2(g.eot)}</td><td>${f2(g.avg)}</td><td>${g.score == null ? '' : g.score.toFixed(1)}</td><td>${g.g || ''}</td><td>${g.d || ''}</td><td>${esc(D.initials[x.code] || '')}</td></tr>`;
  }).join('');
  return `<div class="report">${head(D, st)}<div class="title">LEARNER'S CONTINUOUS ASSESSMENT RESULTS FOR TERM ${D.term} ${esc(D.year)}</div>
  <table class="info"><tr><td>NAME: ${esc(st.name)}</td><td>CLASS: ${esc(st.class)} ${esc(st.stream)}</td><td>TERM: ${D.term}</td><td>YEAR: ${esc(D.year)}</td></tr></table>
  <table><tr><th class="l">SUBJECT</th><th>C/W (50%)</th><th>EOT (50%)</th><th>AVERAGE (100%)</th><th>SCORE (X/3)</th><th>GRADE</th><th>DESCRIPTOR</th><th>INITIALS</th></tr>${body}</table>
  <p><b>PROJECT WORK: ${esc(cm.project)}</b></p>
  <table class="small"><tr><th>0.0 - 1.1</th><th>1.2 - 1.4</th><th>1.5 - 2.0</th><th>2.1 - 2.3</th><th>2.4 - 3.0</th></tr><tr><td>E</td><td>D</td><td>C</td><td>B</td><td>A</td></tr></table>
  ${achieve}${comments(cm)}<p><b>Next term begins on:</b> ${esc(D.settings.nextTerm)}</p></div>`;
}
function reportA(D, st) {
  const mk = {}; D.marks.filter(m => m.studentId === st.id).forEach(m => mk[m.subject + '|' + m.item] = m.value);
  const cm = D.comments.find(c => c.studentId === st.id) || {}, n = +D.settings.openSets || 2, sets = ['S1','S2','S3'].slice(0, n);
  const codes = (st.subjects || '').split(',').filter(Boolean);
  const subs = codes.map(c => D.subjects.find(x => x.code === c)).filter(Boolean).sort((a, b) => (a.type === 'Subsidiary') - (b.type === 'Subsidiary'));
  let total = 0;
  const body = subs.map(x => {
    const g = gradeA(sets.map(i => mk[x.code + '|' + i]), x.type); total += g.p || 0;
    const rs = `rowspan="${n}"`;
    return sets.map((i, k) => `<tr>${k ? '' : `<td ${rs}><b>${esc(x.code)}</b></td><td ${rs} class="l"><b>${esc(x.name)}</b></td>`}<td>${k + 1}</td><td>${f2(num(mk[x.code + '|' + i]))}</td>${k ? '' : `<td ${rs}>${f2(g.avg)}</td><td ${rs}>${g.g || ''}</td><td ${rs}>${g.d || ''}</td><td ${rs}>${esc(D.initials[x.code] || '')}</td>`}</tr>`).join('');
  }).join('');
  return `<div class="report">${head(D, st, true)}
  <table class="info"><tr><td>NAME: ${esc(st.name)}</td><td>STUDENT ID: ${esc(st.studentId)}</td><td>PAYMENT CODE: ${esc(st.paymentCode)}</td></tr>
  <tr><td>CLASS: ${esc(st.class)}</td><td>STREAM: ${esc(st.stream)}</td><td>SEX: ${esc(st.sex)}</td></tr>
  <tr><td>COMBINATION: ${esc(st.combination)}</td><td>TOTAL POINTS: ${total}</td><td>TERM: ${D.term}</td></tr></table>
  <div class="title">A-LEVEL TERM ${D.term} ASSESSMENT RESULTS ${esc(D.year)}</div>
  <table><tr><th>SUBJECT CODE</th><th>SUBJECT NAME</th><th>PAPER</th><th>SCORE</th><th>AVG</th><th>GRADE</th><th>DESCRIPTOR</th><th>INITIAL</th></tr>${body}</table>
  ${comments(cm)}
  <table class="small"><tr><th class="l">GRADING SCALE</th><th>A 80-100 (5)</th><th>B 70-79 (4)</th><th>C 50-69 (3)</th><th>D 40-49 (2)</th><th>E below 40 (1)</th></tr>
  <tr><td class="l">Subsidiary</td><td colspan="2">P (Pass) 50-100 = 1 point</td><td colspan="3">F (Fail) below 50 = 0 points</td></tr></table>${achieve}</div>`;
}

start();
