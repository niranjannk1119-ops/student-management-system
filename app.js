import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendPasswordResetEmail, signOut, onAuthStateChanged, updatePassword
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import {
  getFirestore, doc, setDoc, getDoc, collection, query, getDocs,
  addDoc, serverTimestamp, orderBy, limit, deleteDoc, where, onSnapshot, updateDoc, arrayUnion
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC0v2RWJvF03HHnK2Upv134Ik8eScYE1AU",
  authDomain: "niru-study-notes.firebaseapp.com",
  projectId: "niru-study-notes",
  storageBucket: "niru-study-notes.firebasestorage.app",
  messagingSenderId: "497405407178",
  appId: "1:497405407178:web:f3a7398d172e5381112933",
  measurementId: "G-5KCS77Y8QC"
};

const ADMIN_UID = "Kbh5nTxWNgf2ObLIXfGhJ5O4YfG3";
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);

let profile = null, selectedStudentStatus = "pending", studentSemester = "All", adminSemester = "All";
let presenceTimer = null, presenceRefreshTimer = null, cachedStudents = [];
const ONLINE_WINDOW_MS = 90 * 1000;

function notice(message, error = false) {
  const n = $("notice");
  if (!n) return;
  n.textContent = message;
  n.className = "notice show" + (error ? " error" : "");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function safe(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function showForm(which) {
  ["loginForm", "registerForm", "forgotForm"].forEach(id => $(id)?.classList.toggle("hidden", id !== which));
  if ($("authTitle")) {
    $("authTitle").textContent = which === "loginForm" ? "Student Login" : which === "registerForm" ? "Create an account" : "Forgot password";
  }
  if ($("authDescription")) {
    $("authDescription").textContent = which === "loginForm" ? "Sign in using your registered email address and password." : "";
  }
  if ($("notice")) $("notice").className = "notice";
}

function hideAllStudentSubViews() {
  ["studentView", "musicCollectionView", "resultsPageView", "notificationsView", "passwordSettingsView"].forEach(id => {
    $(id)?.classList.add("hidden");
  });
}

function showView(which) {
  ["authView", "studentView", "adminView", "musicCollectionView", "resultsPageView", "notificationsView", "passwordSettingsView"].forEach(id => {
    $(id)?.classList.toggle("hidden", id !== which);
  });
  document.body.classList.toggle("auth-mode", which === "authView");
  // Keep floating mini music player synchronized across view changes without stopping playback
  if (typeof syncMiniPlayerAcrossViews === "function") {
    syncMiniPlayerAcrossViews(which);
  }
}

function openHeaderMenu() {
  $("headerMenuBackdrop")?.classList.remove("hidden");
  $("headerMenuDropdown")?.classList.remove("hidden");
}

function closeHeaderMenu() {
  $("headerMenuBackdrop")?.classList.add("hidden");
  $("headerMenuDropdown")?.classList.add("hidden");
}

function validPhone(p) {
  return /^[6-9]\d{9}$/.test(p);
}

function err(e) {
  const m = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/weak-password": "Use at least 8 characters for your password.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again.",
    "auth/network-request-failed": "Network error. Check your internet connection.",
    "permission-denied": "Firestore denied the action. Check that the supplied rules are published."
  };
  return m[e.code] || e.message || "Something went wrong.";
}

async function getProfile(uid) {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? { uid, ...s.data() } : null;
}

function isAdmin(u) {
  return !!u && u.uid === ADMIN_UID;
}

function semesterButtons(target, selected, callback) {
  const el = $(target);
  if (!el) return;
  el.innerHTML = ["All", 1, 2, 3, 4, 5, 6]
    .map(v => `<button class="tab ${String(v) === String(selected) ? "active" : ""}" data-sem="${v}">${v === "All" ? "All" : "Semester " + v}</button>`)
    .join("");
  el.querySelectorAll("button").forEach(b => (b.onclick = () => callback(b.dataset.sem)));
}

async function readMaterials() {
  const snap = await getDocs(query(collection(db, "materials"), orderBy("createdAt", "desc"), limit(200)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

function renderMaterialCards(target, items, semester, admin = false) {
  const el = $(target);
  if (!el) return;
  const filtered = items.filter(m => semester === "All" || String(m.semester) === String(semester));
  el.innerHTML = filtered.length
    ? filtered.map(m => `<article class="material-card"><h3>${safe(m.title)}</h3><p class="muted">Semester ${safe(m.semester)}</p><a href="${safe(m.url)}" target="_blank" rel="noopener">Open PDF ↗</a>${admin ? ` <button class="danger" data-delete-material="${safe(m.id)}">Delete</button>` : ""}</article>`).join("")
    : '<div class="list-item">No study materials published for this semester yet.</div>';
}

async function renderStudent(profileData) {
  profile = profileData;
  $("studentWelcome").textContent = profileData.name || "Student account";
  $("studentEmail").textContent = profileData.email || "";
  const approved = profileData.status === "approved";
  $("studentStatus").textContent = approved ? "Approved" : `Account ${profileData.status || "pending"}`;
  $("studentStatus").className = "status " + (approved ? "approved" : "");
  showView("studentView");
  $("studentMaterials").innerHTML = '<div class="list-item">Loading study materials…</div>';
  const bindSemesterTabs = () => {
    semesterButtons("studentSemesterTabs", studentSemester, v => {
      studentSemester = v;
      bindSemesterTabs();
      if (window.__studentMaterials) renderMaterialCards("studentMaterials", window.__studentMaterials, studentSemester);
    });
  };
  bindSemesterTabs();
  if (!approved) {
    $("studentMaterials").innerHTML = '<div class="list-item">Your account is awaiting approval.</div>';
    return;
  }
  try {
    const materials = await readMaterials();
    window.__studentMaterials = materials;
    renderMaterialCards("studentMaterials", materials, studentSemester);
  } catch (ex) {
    $("studentMaterials").innerHTML = `<div class="list-item">${safe(err(ex))}</div>`;
  }
}

async function renderAdmin() {
  showView("adminView");
  $("adminEmail").textContent = auth.currentUser?.email || "";
  const [users, presenceSnap, materials] = await Promise.all([
    getDocs(query(collection(db, "users"), limit(500))),
    getDocs(query(collection(db, "presence"), limit(500))),
    readMaterials()
  ]);
  const students = users.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.role === "student");
  cachedStudents = students;
  const pending = students.filter(s => s.status === "pending"),
    approved = students.filter(s => s.status === "approved"),
    rejected = students.filter(s => s.status === "rejected");
  $("studentCounts").textContent = `Pending: ${pending.length}  ·  Approved: ${approved.length}  ·  Rejected: ${rejected.length}`;
  const shown = students.filter(s => s.status === selectedStudentStatus);
  $("studentList").innerHTML = shown.length
    ? shown.map(s => `<div class="list-item"><div><strong>${safe(s.name)}</strong><p>${safe(s.email)}</p><p>UID: ${safe(s.uid)}</p></div><div class="actions">${s.status === "pending" ? `<button class="approve" data-review="${safe(s.uid)}" data-status="approved">Approve</button><button class="danger" data-review="${safe(s.uid)}" data-status="rejected">Reject</button>` : ""}<details class="student-menu"><summary aria-label="Student options">⋮</summary><div class="student-menu-items"><button type="button" data-student-info="${safe(s.uid)}">Information</button><button type="button" data-student-edit="${safe(s.uid)}">Edit details</button>${s.status !== "pending" ? `<button type="button" data-review="${safe(s.uid)}" data-status="pending">Move to Pending</button>` : ""}<button type="button" class="menu-delete" data-student-delete="${safe(s.uid)}">Delete profile</button></div></details></div></div>`).join("")
    : '<div class="list-item">No students in this category.</div>';
  const presenceMap = new Map(presenceSnap.docs.map(d => [d.id, d.data()]));
  const onlineNow = approved.filter(s => isOnline(presenceMap.get(s.uid))).length;
  $("presenceTotal").textContent = String(approved.length);
  $("presenceOnline").textContent = String(onlineNow);
  $("presenceOffline").textContent = String(Math.max(0, approved.length - onlineNow));
  const draw = () => {
    semesterButtons("adminSemesterTabs", adminSemester, v => {
      adminSemester = v;
      draw();
    });
    renderMaterialCards("adminMaterialCards", materials, adminSemester, true);
  };
  draw();
  $("adminMaterials").innerHTML = materials.length
    ? materials.map(m => `<div class="list-item"><div><strong>${safe(m.title)}</strong><p>Semester ${safe(m.semester)}</p></div><div class="actions"><a href="${safe(m.url)}" target="_blank" rel="noopener">Open PDF</a><button class="danger" data-delete-material="${safe(m.id)}">Delete</button></div></div>`).join("")
    : '<div class="list-item">No materials added yet.</div>';
  await loadAdminNotifications();
  showView("adminView");
}

async function recordLogin(user) {
  await addDoc(collection(db, "loginHistory"), { uid: user.uid, email: user.email || "", at: serverTimestamp() });
}

async function updatePresence(user, studentProfile = profile) {
  await setDoc(doc(db, "presence", user.uid), { uid: user.uid, name: studentProfile?.name || "Student", email: user.email || "", lastSeen: serverTimestamp() }, { merge: true });
}

function onPresenceVisible() {
  if (document.visibilityState === "visible" && auth.currentUser && !isAdmin(auth.currentUser)) {
    updatePresence(auth.currentUser, profile).catch(console.warn);
  }
}

function startPresence(user, studentProfile) {
  stopPresence();
  profile = studentProfile;
  updatePresence(user, studentProfile).catch(console.warn);
  presenceTimer = setInterval(() => updatePresence(user, studentProfile).catch(console.warn), 30000);
  document.addEventListener("visibilitychange", onPresenceVisible);
}

function stopPresence() {
  if (presenceTimer) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
  document.removeEventListener("visibilitychange", onPresenceVisible);
}

function isOnline(p) {
  const t = p?.lastSeen?.toDate?.()?.getTime?.();
  return !!t && (Date.now() - t) < ONLINE_WINDOW_MS;
}

async function showPresenceList(which) {
  $("presenceDetail").classList.remove("hidden");
  $("studentHistoryPanel").classList.add("hidden");
  const list = $("presenceDetailList");
  list.innerHTML = '<div class="list-item">Loading students…</div>';
  try {
    const [us, ps] = await Promise.all([getDocs(query(collection(db, "users"), limit(500))), getDocs(query(collection(db, "presence"), limit(500)))]);
    cachedStudents = us.docs.map(d => ({ uid: d.id, ...d.data() })).filter(s => s.role === "student" && s.status === "approved");
    const pm = new Map(ps.docs.map(d => [d.id, d.data()]));
    const arr = which === "all" ? cachedStudents : cachedStudents.filter(s => isOnline(pm.get(s.uid)) === (which === "online"));
    $("presenceDetailTitle").textContent = `${which === "all" ? "All approved" : which === "online" ? "Online" : "Offline"} students (${arr.length})`;
    list.innerHTML = arr.length
      ? arr.map(s => `<button class="student-presence-row" data-student-history="${safe(s.uid)}"><span><strong>${safe(s.name || "Student")}</strong><small>${safe(s.phone || s.email || "")}</small></span><span class="presence-dot ${isOnline(pm.get(s.uid)) ? "online" : "offline"}">${isOnline(pm.get(s.uid)) ? "Online" : "Offline"} · View history →</span></button>`).join("")
      : '<div class="list-item">No students in this category.</div>';
  } catch (e) {
    list.innerHTML = `<div class="list-item">${safe(err(e))}</div>`;
  }
}

async function showStudentHistory(uid) {
  $("presenceDetail").classList.add("hidden");
  $("studentHistoryPanel").classList.remove("hidden");
  const s = cachedStudents.find(x => x.uid === uid);
  $("studentHistoryTitle").textContent = `Login history: ${s?.name || "Student"}`;
  const list = $("studentHistoryList");
  list.innerHTML = '<div class="list-item">Loading the latest 20 records…</div>';
  try {
    const snap = await getDocs(query(collection(db, "loginHistory"), where("uid", "==", uid)));
    const records = snap.docs.map(d => d.data()).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0)).slice(0, 20);
    list.innerHTML = records.map((x, i) => {
      const dt = x.at?.toDate?.().toLocaleString() || "Time unavailable";
      return `<div class="history-row"><span class="history-number">${i + 1}</span><div><strong>${safe(dt)}</strong><small>${safe(x.email || s?.email || "")}</small></div></div>`;
    }).join("") || '<div class="list-item">No login history recorded for this student yet.</div>';
  } catch (e) {
    list.innerHTML = `<div class="list-item">${safe(err(e))}</div>`;
  }
}

// Hamburger Menu & Sub-Views Navigation
$("headerMenuBtn")?.addEventListener("click", () => {
  const isHidden = $("headerMenuDropdown")?.classList.contains("hidden");
  if (isHidden) openHeaderMenu();
  else closeHeaderMenu();
});
$("headerMenuBackdrop")?.addEventListener("click", closeHeaderMenu);

$("menuHomeOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  if (isAdmin(auth.currentUser)) {
    showView("adminView");
  } else {
    showView("studentView");
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuMusicOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  renderSongCollectionList();
  showView("musicCollectionView");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuResultsOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  showView("resultsPageView");
  await loadWhatsappChannelLink();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuPasswordOption")?.addEventListener("click", () => {
  closeHeaderMenu();
  showView("passwordSettingsView");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("menuSignOutOption")?.addEventListener("click", async () => {
  closeHeaderMenu();
  stopTrackPlayback();
  await signOut(auth);
  profile = null;
  showView("authView");
  showForm("loginForm");
});

$("headerNotifBtn")?.addEventListener("click", async () => {
  closeHeaderMenu();
  showView("notificationsView");
  await loadStudentNotifications();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("headerMsgBtn")?.addEventListener("click", () => {
  closeHeaderMenu();
  ensureChatUI();
  toggleChat(true);
});

$("closeMusicSectionBtn")?.addEventListener("click", () => showView("studentView"));
$("closeResultsSectionBtn")?.addEventListener("click", () => showView("studentView"));
$("closeNotificationsBtn")?.addEventListener("click", () => showView("studentView"));
$("closePasswordSectionBtn")?.addEventListener("click", () => showView("studentView"));

// Notifications & WhatsApp Link Helpers
async function loadStudentNotifications() {
  const list = $("studentNotificationsList");
  if (!list) return;
  list.innerHTML = '<div class="list-item">Loading notifications…</div>';
  try {
    const snap = await getDocs(query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(30)));
    list.innerHTML = snap.empty
      ? '<div class="list-item">No notifications from Admin yet.</div>'
      : snap.docs.map(d => {
          const n = d.data();
          const dt = n.createdAt?.toDate?.().toLocaleString() || "";
          return `<div class="list-item"><div><strong>${safe(n.title)}</strong><p>${safe(n.message)}</p><small class="muted">${safe(dt)}</small></div></div>`;
        }).join("");
  } catch (ex) {
    list.innerHTML = `<div class="list-item">${safe(err(ex))}</div>`;
  }
}

async function loadAdminNotifications() {
  const list = $("adminNotificationsList");
  if (!list) return;
  try {
    const snap = await getDocs(query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(20)));
    list.innerHTML = snap.empty
      ? '<div class="list-item">No notifications sent yet.</div>'
      : snap.docs.map(d => {
          const n = d.data();
          return `<div class="list-item"><div><strong>${safe(n.title)}</strong><p>${safe(n.message)}</p></div><button class="danger" data-delete-notif="${safe(d.id)}">Delete</button></div>`;
        }).join("");
  } catch (ex) {
    list.innerHTML = `<div class="list-item">${safe(err(ex))}</div>`;
  }
}

async function loadWhatsappChannelLink() {
  const btn = $("joinWhatsappBtn");
  const unavail = $("whatsappUnavailableMsg");
  if (!btn) return;
  try {
    const snap = await getDoc(doc(db, "settings", "university"));
    if (snap.exists() && snap.data().whatsappUrl) {
      const url = snap.data().whatsappUrl;
      btn.href = url;
      btn.classList.remove("hidden");
      unavail?.classList.add("hidden");
      if ($("whatsappChannelUrlInput")) $("whatsappChannelUrlInput").value = url;
    }
  } catch (ex) {
    console.warn("Could not fetch WhatsApp link:", ex);
  }
}

$("sendNotificationForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!isAdmin(auth.currentUser)) return;
  try {
    await addDoc(collection(db, "notifications"), {
      title: $("notifTitleInput").value.trim(),
      message: $("notifMessageInput").value.trim(),
      sender: "Admin",
      createdAt: serverTimestamp()
    });
    e.target.reset();
    await loadAdminNotifications();
    notice("Notification sent to students.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

document.addEventListener("click", async e => {
  const delNotif = e.target.closest("[data-delete-notif]");
  if (!delNotif || !isAdmin(auth.currentUser)) return;
  try {
    await deleteDoc(doc(db, "notifications", delNotif.dataset.deleteNotif));
    await loadAdminNotifications();
    notice("Notification deleted.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("whatsappSettingsForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!isAdmin(auth.currentUser)) return;
  try {
    const url = $("whatsappChannelUrlInput").value.trim();
    await setDoc(doc(db, "settings", "university"), { whatsappUrl: url, updatedAt: serverTimestamp() }, { merge: true });
    if ($("joinWhatsappBtn")) $("joinWhatsappBtn").href = url;
    notice("WhatsApp Channel link saved.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

// Auth Event Listeners
$("showRegister").onclick = () => showForm("registerForm");
$("showLogin").onclick = () => showForm("loginForm");
$("forgotLink").onclick = () => showForm("forgotForm");
$("forgotBack").onclick = () => showForm("loginForm");
$("showPassword").onchange = e => ($("loginPassword").type = e.target.checked ? "text" : "password");

$("registerForm").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("regName").value.trim(), email = $("regEmail").value.trim().toLowerCase(), password = $("regPassword").value;
  if (password !== $("regConfirm").value) return notice("Passwords do not match.", true);
  try {
    const c = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, "users", c.user.uid), { name, email, role: "student", status: "pending", createdAt: serverTimestamp() });
    await signOut(auth);
    e.target.reset();
    showForm("loginForm");
    notice("Registration submitted. Please wait for administrator approval.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const submitButton = e.submitter || $("loginForm").querySelector('button[type="submit"]');
  if (submitButton?.disabled) return;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Signing in…";
  }
  try {
    const email = $("loginEmail").value.trim().toLowerCase();
    const c = await signInWithEmailAndPassword(auth, email, $("loginPassword").value);
    recordLogin(c.user).catch(ex => console.warn("Login history could not be saved:", ex));
  } catch (ex) {
    notice(err(ex), true);
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "Sign In";
    }
  }
});

$("forgotForm").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const email = $("forgotEmail").value.trim().toLowerCase();
    await sendPasswordResetEmail(auth, email);
    e.target.reset();
    showForm("loginForm");
    notice("Password-reset link sent. Check your inbox and spam folder.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("studentLogout").onclick = async () => {
  stopTrackPlayback();
  await signOut(auth);
  profile = null;
  showView("authView");
  showForm("loginForm");
};
$("adminLogout").onclick = $("studentLogout").onclick;

$("refreshAdmin").onclick = async () => {
  try {
    await renderAdmin();
    notice("Student list refreshed.");
  } catch (e) {
    notice(err(e), true);
  }
};

document.querySelectorAll(".status-tabs .tab").forEach(b => (b.onclick = async () => {
  selectedStudentStatus = b.dataset.status;
  document.querySelectorAll(".status-tabs .tab").forEach(x => x.classList.toggle("active", x === b));
  await renderAdmin();
}));

$("studentList").addEventListener("click", async e => {
  const b = e.target.closest("[data-review]");
  if (!b || !isAdmin(auth.currentUser)) return;
  try {
    await setDoc(doc(db, "users", b.dataset.review), { status: b.dataset.status, reviewedAt: serverTimestamp() }, { merge: true });
    await renderAdmin();
    notice(`Student ${b.dataset.status}.`);
  } catch (ex) {
    notice(err(ex), true);
  }
});

let editingStudent = null;
function closeStudentDialog() {
  $("studentManageDialog").close();
  editingStudent = null;
}
$("closeManageDialog").onclick = closeStudentDialog;

$("studentList").addEventListener("click", async e => {
  const info = e.target.closest("[data-student-info]");
  const edit = e.target.closest("[data-student-edit]");
  if (!isAdmin(auth.currentUser)) return;
  const uid = info?.dataset.studentInfo || edit?.dataset.studentEdit;
  if (!uid) return;
  const student = cachedStudents.find(x => x.uid === uid);
  if (!student) return notice("Student record not found. Refresh and try again.", true);

  if (info) {
    $("manageDialogTitle").textContent = "Student information";
    $("manageStudentName").value = student.name || "";
    $("manageStudentEmail").value = student.email || "";
    $("manageStudentStatus").value = student.status || "pending";
    $("manageStudentUid").textContent = "UID: " + student.uid;
    $("studentManageForm").querySelectorAll("input,select").forEach(x => (x.disabled = true));
    $("saveStudentDetails").classList.add("hidden");
    $("studentManageDialog").showModal();
  } else if (edit) {
    editingStudent = student;
    $("manageDialogTitle").textContent = "Edit student details";
    $("manageStudentName").value = student.name || "";
    $("manageStudentEmail").value = student.email || "";
    $("manageStudentStatus").value = student.status || "pending";
    $("manageStudentUid").textContent = "UID: " + student.uid;
    $("studentManageForm").querySelectorAll("input,select").forEach(x => (x.disabled = false));
    $("saveStudentDetails").classList.remove("hidden");
    $("studentManageDialog").showModal();
  }
});

$("studentList").addEventListener("click", async e => {
  const del = e.target.closest("[data-student-delete]");
  if (!del || !isAdmin(auth.currentUser)) return;
  const uid = del.dataset.studentDelete;
  const student = cachedStudents.find(x => x.uid === uid);
  if (!student) return notice("Student record not found. Refresh and try again.", true);
  const confirmed = confirm(`Delete the Firestore profile for ${student.name || student.email}? This also removes their presence and login-history records. Their Firebase Authentication sign-in account will remain; deleting another user's Auth account requires a paid-plan backend.`);
  if (!confirmed) return;
  try {
    const [presenceSnap, historySnap] = await Promise.all([
      getDocs(query(collection(db, "presence"), where("uid", "==", uid))),
      getDocs(query(collection(db, "loginHistory"), where("uid", "==", uid)))
    ]);
    const cleanup = [...presenceSnap.docs, ...historySnap.docs];
    for (const item of cleanup) await deleteDoc(item.ref);
    await deleteDoc(doc(db, "users", uid));
    await renderAdmin();
    notice("Student profile and associated activity records deleted. Authentication account remains.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("studentManageForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!editingStudent || !isAdmin(auth.currentUser)) return;
  const payload = {
    uid: editingStudent.uid,
    name: $("manageStudentName").value.trim(),
    email: $("manageStudentEmail").value.trim().toLowerCase(),
    status: $("manageStudentStatus").value
  };
  if (!payload.name) return notice("Enter a valid student name.", true);
  try {
    await setDoc(doc(db, "users", editingStudent.uid), { name: payload.name, status: payload.status }, { merge: true });
    closeStudentDialog();
    await renderAdmin();
    notice("Student details updated.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

$("addMaterialForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!isAdmin(auth.currentUser)) return;
  try {
    await addDoc(collection(db, "materials"), {
      title: $("materialTitle").value.trim(),
      semester: Number($("materialSemester").value),
      url: $("materialUrl").value.trim(),
      createdAt: serverTimestamp(),
      createdBy: auth.currentUser.uid
    });
    e.target.reset();
    await renderAdmin();
    notice("PDF added to the study library.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-delete-material]");
  if (!b || !isAdmin(auth.currentUser)) return;
  if (!confirm("Delete this study material?")) return;
  try {
    await deleteDoc(doc(db, "materials", b.dataset.deleteMaterial));
    await renderAdmin();
    notice("Material deleted.");
  } catch (ex) {
    notice(err(ex), true);
  }
});

// Change Password Form (Firebase Authentication)
$("changePasswordForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  const p = $("newPassword").value;
  if (p !== $("confirmNewPassword").value) return notice("Passwords do not match.", true);
  try {
    await updatePassword(auth.currentUser, p);
    e.target.reset();
    notice("Password updated successfully.");
  } catch (ex) {
    notice(ex.code === "auth/requires-recent-login" ? "Please sign out and sign in again before changing your password." : err(ex), true);
  }
});

$("presenceTotalCard").onclick = () => showPresenceList("all");
$("presenceOnlineCard").onclick = () => showPresenceList("online");
$("presenceOfflineCard").onclick = () => showPresenceList("offline");
$("presenceDetailList").addEventListener("click", e => {
  const b = e.target.closest("[data-student-history]");
  if (b) showStudentHistory(b.dataset.studentHistory);
});
$("backToPresence").onclick = () => {
  $("studentHistoryPanel").classList.add("hidden");
  $("presenceDetail").classList.remove("hidden");
};
$("backToPresenceDashboard").onclick = () => {
  $("presenceDetail").classList.add("hidden");
  $("studentHistoryPanel").classList.add("hidden");
};

// =========================================================================
// 30-SONG STUDY SOUNDTRACK & FLOATING MINI MUSIC PLAYER (BOTTOM-LEFT)
// =========================================================================
const STUDY_SONGS = [
  { id: 1, name: "Built for More (Theme)", src: "assets/login-song.mpeg", cover: "assets/built-for-more-cover.jpeg" },
  ...Array.from({ length: 29 }, (_, idx) => {
    const num = idx + 2;
    return {
      id: num,
      name: `Study Focus Track ${num}`,
      src: `assets/song-${num}.mp3`,
      cover: "assets/built-for-more-cover.jpeg"
    };
  })
];

let currentSongIndex = 0;
let miniPlayerDismissed = false;
let miniPlayerInitialized = false;

function injectFloatingMiniPlayerStylesAndDOM() {
  if (miniPlayerInitialized) return;
  miniPlayerInitialized = true;

  // Hide any static bottom-right player markup from index.html so only our dynamic bottom-left player shows
  const legacyPlayer = $("floatingMusicPlayer");
  if (legacyPlayer) {
    legacyPlayer.classList.add("hidden");
    legacyPlayer.style.display = "none";
  }

  if (!document.getElementById("niruMiniPlayerStyles")) {
    const styleEl = document.createElement("style");
    styleEl.id = "niruMiniPlayerStyles";
    styleEl.textContent = `
      .niru-mini-player {
        position: fixed;
        left: 16px;
        bottom: 16px;
        width: 300px;
        max-width: calc(100vw - 32px);
        background: linear-gradient(135deg, rgba(8, 62, 117, 0.96), rgba(13, 79, 208, 0.94));
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.28);
        border-radius: 16px;
        padding: 12px 14px;
        box-shadow: 0 14px 34px rgba(6, 26, 54, 0.36);
        z-index: 43;
        font-family: Arial, Helvetica, sans-serif;
        transition: transform 0.22s ease, opacity 0.22s ease;
      }
      .niru-mini-player.hidden {
        display: none !important;
      }
      .niru-mp-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 10px;
      }
      .niru-mp-meta {
        min-width: 0;
        flex: 1;
      }
      .niru-mp-badge {
        display: inline-block;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.9px;
        text-transform: uppercase;
        color: #cfe2ff;
        background: rgba(255, 255, 255, 0.14);
        padding: 2px 7px;
        border-radius: 999px;
        margin-bottom: 4px;
      }
      .niru-mp-title {
        display: block;
        font-size: 13.5px;
        font-weight: 700;
        color: #ffffff;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .niru-mp-close {
        background: rgba(255, 255, 255, 0.14);
        border: 0;
        color: #ffffff;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        font-size: 16px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
      }
      .niru-mp-close:hover {
        background: rgba(255, 255, 255, 0.28);
      }
      .niru-mp-controls {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;
      }
      .niru-mp-btn {
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
        border-radius: 9px;
        padding: 7px 6px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 3px;
        white-space: nowrap;
      }
      .niru-mp-btn:hover {
        background: rgba(255, 255, 255, 0.24);
      }
      .niru-mp-btn-primary {
        background: #ffffff;
        color: #083e75;
        border-color: #ffffff;
      }
      .niru-mp-btn-primary:hover {
        background: #eaf1ff;
      }
      .song-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 14px;
        border: 1px solid #dce6f4;
        border-radius: 12px;
        background: #fbfdff;
        cursor: pointer;
      }
      .song-row:hover {
        background: #edf3ff;
        border-color: #9bb8e6;
      }
      .song-row.active {
        background: #e9effc;
        border-color: #0d4fd0;
      }
      @media (max-width: 650px) {
        .niru-mini-player {
          left: 12px;
          bottom: 12px;
          width: calc(100vw - 86px);
          max-width: 310px;
          padding: 10px 12px;
        }
        .niru-mp-btn {
          padding: 6px 4px;
          font-size: 11px;
        }
      }
    `;
    document.head.appendChild(styleEl);
  }

  if (!document.getElementById("niruFloatingMiniPlayer")) {
    document.body.insertAdjacentHTML("beforeend", `
      <aside id="niruFloatingMiniPlayer" class="niru-mini-player hidden" aria-label="Floating Mini Music Player">
        <div class="niru-mp-header">
          <div class="niru-mp-meta">
            <span id="niruMpTrackNum" class="niru-mp-badge">Song 1 of 30</span>
            <strong id="niruMpSongTitle" class="niru-mp-title">Built for More (Theme)</strong>
          </div>
          <button id="niruMpCloseBtn" class="niru-mp-close" type="button" aria-label="Close mini player">×</button>
        </div>
        <div class="niru-mp-controls">
          <button id="niruMpPrevBtn" class="niru-mp-btn" type="button" title="Previous song">⏮ Prev</button>
          <button id="niruMpPlayPauseBtn" class="niru-mp-btn niru-mp-btn-primary" type="button" title="Play or Pause">▶ Play</button>
          <button id="niruMpNextBtn" class="niru-mp-btn" type="button" title="Next song">Next ⏭</button>
          <button id="niruMpStopBtn" class="niru-mp-btn" type="button" title="Stop playback">■ Stop</button>
        </div>
      </aside>
    `);

    $("niruMpPrevBtn")?.addEventListener("click", () => playTrackByIndex(currentSongIndex - 1));
    $("niruMpPlayPauseBtn")?.addEventListener("click", togglePlayPauseTrack);
    $("niruMpNextBtn")?.addEventListener("click", () => playTrackByIndex(currentSongIndex + 1));
    $("niruMpStopBtn")?.addEventListener("click", stopTrackPlayback);
    $("niruMpCloseBtn")?.addEventListener("click", () => {
      miniPlayerDismissed = true;
      $("niruFloatingMiniPlayer")?.classList.add("hidden");
    });
  }
}

function syncMiniPlayerAcrossViews(activeViewId) {
  const miniPlayer = $("niruFloatingMiniPlayer");
  const audio = $("studyAudio");
  if (!miniPlayer || !audio) return;

  if (activeViewId === "authView") {
    miniPlayer.classList.add("hidden");
    return;
  }

  // Keep mini player visible across Home Page, Music Section, Change Password, Results, and Notifications
  const hasActiveTrack = !audio.paused || audio.currentTime > 0;
  if (hasActiveTrack && !miniPlayerDismissed) {
    miniPlayer.classList.remove("hidden");
  }
}

function updateMusicPlayerUI(isPlaying) {
  injectFloatingMiniPlayerStylesAndDOM();
  const song = STUDY_SONGS[currentSongIndex];
  if (!song) return;

  const formattedLabel = `${song.id}. ${song.name}`;

  // Update dynamic bottom-left floating mini player
  if ($("niruMpTrackNum")) $("niruMpTrackNum").textContent = `Song ${song.id} of ${STUDY_SONGS.length}`;
  if ($("niruMpSongTitle")) $("niruMpSongTitle").textContent = song.name;
  if ($("niruMpPlayPauseBtn")) $("niruMpPlayPauseBtn").textContent = isPlaying ? "Ⅱ Pause" : "▶ Play";

  // Update Music Section collection banner
  if ($("collectionCurrentTitle")) $("collectionCurrentTitle").textContent = formattedLabel;
  if ($("collectionCover")) $("collectionCover").src = song.cover;
  if ($("collectionPlaybackState")) {
    $("collectionPlaybackState").textContent = isPlaying ? "Playing now…" : "Paused";
  }

  // Update optional legacy inline music controls if present
  if ($("musicStatus")) $("musicStatus").textContent = isPlaying ? "Playing" : "Paused";
  if ($("musicPlay")) $("musicPlay").textContent = isPlaying ? "Ⅱ Pause music" : "▶ Play music";

  renderSongCollectionList();
}

function playTrackByIndex(index) {
  injectFloatingMiniPlayerStylesAndDOM();
  const audio = $("studyAudio");
  if (!audio) return;

  currentSongIndex = (index + STUDY_SONGS.length) % STUDY_SONGS.length;
  const song = STUDY_SONGS[currentSongIndex];

  miniPlayerDismissed = false;
  if (!document.body.classList.contains("auth-mode")) {
    $("niruFloatingMiniPlayer")?.classList.remove("hidden");
  }

  audio.src = song.src;
  audio.play()
    .then(() => {
      updateMusicPlayerUI(true);
    })
    .catch(() => {
      updateMusicPlayerUI(false);
      notice(`Audio could not play (${song.src}). Check the supplied audio file.`, true);
    });
}

function togglePlayPauseTrack() {
  injectFloatingMiniPlayerStylesAndDOM();
  const audio = $("studyAudio");
  if (!audio) return;

  if (audio.paused) {
    miniPlayerDismissed = false;
    if (!document.body.classList.contains("auth-mode")) {
      $("niruFloatingMiniPlayer")?.classList.remove("hidden");
    }
    if (!audio.getAttribute("src")) {
      playTrackByIndex(currentSongIndex);
    } else {
      audio.play()
        .then(() => updateMusicPlayerUI(true))
        .catch(() => notice("Audio could not play. Check the supplied audio file.", true));
    }
  } else {
    audio.pause();
    updateMusicPlayerUI(false);
  }
}

function stopTrackPlayback() {
  const audio = $("studyAudio");
  if (!audio) return;

  audio.pause();
  audio.currentTime = 0;
  updateMusicPlayerUI(false);

  if ($("collectionPlaybackState")) {
    $("collectionPlaybackState").textContent = "Select any song below to play";
  }
  if ($("musicStatus")) $("musicStatus").textContent = "Stopped";
  if ($("musicPlay")) $("musicPlay").textContent = "▶ Play music";
}

function renderSongCollectionList() {
  const container = $("songListContainer");
  const audio = $("studyAudio");
  if (!container) return;

  container.innerHTML = STUDY_SONGS.map((s, idx) => {
    const isCurrentPlaying = idx === currentSongIndex && audio && !audio.paused;
    return `
      <div class="song-row ${isCurrentPlaying ? "active" : ""}" data-song-index="${idx}">
        <span><strong>${s.id}. ${safe(s.name)}</strong></span>
        <span class="blue-text small">${isCurrentPlaying ? "Playing" : "▶ Play"}</span>
      </div>`;
  }).join("");

  container.querySelectorAll(".song-row").forEach(row => {
    row.addEventListener("click", () => {
      playTrackByIndex(Number(row.dataset.songIndex));
    });
  });
}

// Reuse existing studyAudio element and bind single listeners cleanly
(function initAudioBindings() {
  injectFloatingMiniPlayerStylesAndDOM();
  const audio = $("studyAudio");
  if (!audio) return;

  if ($("musicPlay")) $("musicPlay").onclick = togglePlayPauseTrack;
  if ($("musicStop")) $("musicStop").onclick = stopTrackPlayback;
  if ($("collectionStopBtn")) $("collectionStopBtn").onclick = stopTrackPlayback;

  audio.onplay = () => {
    miniPlayerDismissed = false;
    if (!document.body.classList.contains("auth-mode")) {
      $("niruFloatingMiniPlayer")?.classList.remove("hidden");
    }
    updateMusicPlayerUI(true);
  };

  audio.onpause = () => {
    updateMusicPlayerUI(false);
  };

  audio.onended = () => {
    playTrackByIndex(currentSongIndex + 1);
  };

  renderSongCollectionList();
})();

// ---------------- Ask the Admin: real-time student/admin messaging ----------------
let chatUnsubMessages = null, chatUnsubConversations = null, activeChatUid = null;
let chatIsOpen = false;

function ensureChatUI() {
  if (document.getElementById("chatLauncher")) return;
  document.body.insertAdjacentHTML("beforeend", `
  <button id="chatLauncher" class="chat-launcher" type="button" aria-label="Open messages">✉<span id="chatUnreadBadge" class="chat-unread-badge hidden">!</span></button>
  <section id="chatPanel" class="chat-panel hidden" aria-label="Messages">
   <header class="chat-header"><div><strong id="chatHeading">Ask the Admin</strong><small id="chatSubheading">Send a message</small></div><div class="chat-header-actions"><button id="chatMenuBtn" type="button" aria-label="Chat options">⋮</button><button id="chatClose" type="button" aria-label="Close messages">×</button></div></header>
   <div id="chatHeaderMenu" class="chat-header-menu hidden"><button type="button" data-chat-action="clear">Clear chat for me</button></div>
   <div id="chatConversationList" class="chat-conversation-list hidden"></div>
   <div id="chatMessages" class="chat-messages"><p class="chat-empty">Loading messages…</p></div>
   <form id="chatComposer" class="chat-composer"><textarea id="chatInput" rows="2" maxlength="2000" placeholder="Write your message…" required></textarea><button id="chatSend" type="submit">Send</button></form>
   <p id="chatNote" class="chat-note">Note: Admin will see your message only when they open the app. Please don't worry if you don't receive an immediate reply. Thank you for your patience!</p>
  </section>`);
  $("chatLauncher").onclick = () => toggleChat(true);
  $("chatClose").onclick = () => toggleChat(false);
  $("chatMenuBtn").onclick = () => $("chatHeaderMenu").classList.toggle("hidden");
  $("chatHeaderMenu").addEventListener("click", async e => {
    const action = e.target.closest("[data-chat-action]")?.dataset.chatAction;
    $("chatHeaderMenu").classList.add("hidden");
    if (action === "clear") await clearChatForMe();
  });
  $("chatComposer").addEventListener("submit", sendChatMessage);
  const messageBox = $("chatMessages");
  let pressTimer = null, pressStart = null;
  const cancelPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
  messageBox.addEventListener("pointerdown", e => {
    const bubble = e.target.closest("[data-message-id]");
    if (!bubble) return;
    cancelPress();
    pressStart = { x: e.clientX, y: e.clientY };
    pressTimer = setTimeout(() => {
      pressTimer = null;
      showMessageMenu(bubble.dataset.messageId, bubble.dataset.senderUid, bubble.dataset.messageText, e.clientX, e.clientY);
    }, 550);
  });
  messageBox.addEventListener("pointermove", e => {
    if (pressStart && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 12) cancelPress();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach(type => messageBox.addEventListener(type, cancelPress));
  messageBox.addEventListener("contextmenu", e => {
    const bubble = e.target.closest("[data-message-id]");
    if (!bubble) return;
    e.preventDefault();
    showMessageMenu(bubble.dataset.messageId, bubble.dataset.senderUid, bubble.dataset.messageText, e.clientX, e.clientY);
  });
  document.addEventListener("click", e => {
    if (!e.target.closest("#chatActionMenu")) closeMessageMenu();
    if (!e.target.closest("#chatHeaderMenu") && !e.target.closest("#chatMenuBtn")) $("chatHeaderMenu")?.classList.add("hidden");
  });
}

function toggleChat(open) {
  chatIsOpen = open;
  $("chatPanel").classList.toggle("hidden", !open);
  $("chatLauncher").classList.toggle("chat-launcher-open", open);
  if (open && isAdmin(auth.currentUser)) loadAdminConversations();
}

function stopChatListeners() {
  if (chatUnsubMessages) { chatUnsubMessages(); chatUnsubMessages = null; }
  if (chatUnsubConversations) { chatUnsubConversations(); chatUnsubConversations = null; }
  activeChatUid = null;
}

function openStudentChat() {
  stopChatListeners();
  $("chatHeading").textContent = "Ask the Admin";
  $("chatSubheading").textContent = "Private conversation with the administrator";
  $("chatConversationList").classList.add("hidden");
  $("chatMessages").classList.remove("hidden");
  $("chatComposer").classList.remove("hidden");
  $("chatNote").classList.remove("hidden");
  const uid = auth.currentUser.uid;
  activeChatUid = uid;
  const q = query(collection(db, "conversations", uid, "messages"), orderBy("createdAt", "asc"), limit(200));
  chatUnsubMessages = onSnapshot(q, snap => {
    const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    drawChatMessages(msgs, false);
    snap.docs.forEach(d => {
      const m = d.data();
      if (m.senderRole === "admin" && !m.readByStudent) updateDoc(d.ref, { readByStudent: true }).catch(console.warn);
    });
  }, e => {
    $("chatMessages").innerHTML = `<p class="chat-empty">${safe(err(e))}</p>`;
  });
}

function loadAdminConversations() {
  if (!isAdmin(auth.currentUser)) return;
  if (chatUnsubConversations) chatUnsubConversations();
  $("chatHeading").textContent = "Student Messages";
  $("chatSubheading").textContent = "Choose a student to reply";
  $("chatConversationList").classList.remove("hidden");
  $("chatMessages").classList.remove("hidden");
  $("chatComposer").classList.toggle("hidden", !activeChatUid);
  $("chatNote").classList.add("hidden");
  const q = query(collection(db, "conversations"), orderBy("updatedAt", "desc"), limit(200));
  chatUnsubConversations = onSnapshot(q, snap => {
    const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    $("chatConversationList").innerHTML = rows.length
      ? rows.map(c => `<button type="button" class="chat-conversation ${activeChatUid === c.id ? "active" : ""}" data-chat-uid="${safe(c.id)}"><strong>${safe(c.studentName || c.studentEmail || "Student")}</strong><small>${safe(c.lastMessage || "No messages yet")}</small></button>`).join("")
      : '<p class="chat-empty">No student messages yet.</p>';
  }, e => {
    $("chatConversationList").innerHTML = `<p class="chat-empty">${safe(err(e))}</p>`;
  });
  $("chatConversationList").onclick = e => {
    const b = e.target.closest("[data-chat-uid]");
    if (!b) return;
    openAdminConversation(b.dataset.chatUid, b.querySelector("strong")?.textContent || "Student");
  };
}

function openAdminConversation(uid, name) {
  if (!isAdmin(auth.currentUser)) return;
  if (chatUnsubMessages) { chatUnsubMessages(); chatUnsubMessages = null; }
  activeChatUid = uid;
  $("chatHeading").textContent = name;
  $("chatSubheading").textContent = "Conversation with student";
  $("chatComposer").classList.remove("hidden");
  $("chatNote").classList.add("hidden");
  $("chatConversationList").querySelectorAll(".chat-conversation").forEach(b => b.classList.toggle("active", b.dataset.chatUid === uid));
  const q = query(collection(db, "conversations", uid, "messages"), orderBy("createdAt", "asc"), limit(200));
  chatUnsubMessages = onSnapshot(q, snap => {
    const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    drawChatMessages(msgs, true);
    snap.docs.forEach(d => {
      const m = d.data();
      if (m.senderRole === "student" && !m.readByAdmin) updateDoc(d.ref, { readByAdmin: true }).catch(console.warn);
    });
  }, e => {
    $("chatMessages").innerHTML = `<p class="chat-empty">${safe(err(e))}</p>`;
  });
}

function drawChatMessages(msgs, admin) {
  const box = $("chatMessages"), currentUid = auth.currentUser?.uid;
  const visible = msgs.filter(m => !Array.isArray(m.hiddenFor) || !m.hiddenFor.includes(currentUid));
  box.innerHTML = visible.length
    ? visible.map(m => {
        const mine = admin ? m.senderRole === "admin" : m.senderRole === "student";
        const time = m.createdAt?.toDate?.().toLocaleString?.() || "";
        const ticks = admin
          ? (m.senderRole === "admin"
              ? (m.readByStudent ? "<span class='chat-ticks read'>✓✓</span>" : "<span class='chat-ticks'>✓</span>")
              : (m.readByAdmin ? "<span class='chat-ticks read'>✓✓</span>" : ""))
          : "";
        const blueDeleted = admin && m.studentDeletedForMe;
        const edited = m.editedAt ? " · edited" : "";
        return `<article class="chat-bubble ${mine ? "mine" : "theirs"} ${blueDeleted ? "student-deleted-blue" : ""}" data-message-id="${safe(m.id)}" data-sender-uid="${safe(m.senderUid)}" data-message-text="${safe(m.text)}"><div>${safe(m.text)}</div><small>${safe(time)}${edited} ${ticks}</small></article>`;
      }).join("")
    : '<p class="chat-empty">No messages yet. Start the conversation below.</p>';
  box.scrollTop = box.scrollHeight;
}

function closeMessageMenu() {
  const menu = document.getElementById("chatActionMenu");
  if (menu) menu.remove();
}

function showMessageMenu(messageId, senderUid, messageText, x, y) {
  closeMessageMenu();
  const admin = isAdmin(auth.currentUser), own = senderUid === auth.currentUser?.uid;
  const menu = document.createElement("div");
  menu.id = "chatActionMenu";
  menu.className = "chat-action-menu";
  const options = [];
  options.push(`<button type="button" data-message-action="hide">Delete for me</button>`);
  if (admin) {
    options.push(`<button type="button" data-message-action="everyone" class="menu-danger">Delete for everyone</button>`);
    options.push(`<button type="button" data-message-action="edit">Edit message</button>`);
  } else if (own) {
    options.push(`<button type="button" data-message-action="edit">Edit message</button>`);
  }
  menu.innerHTML = options.join("");
  document.body.appendChild(menu);
  const left = Math.max(8, Math.min(x, window.innerWidth - 190));
  const top = Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8));
  menu.style.left = left + "px";
  menu.style.top = top + "px";
  menu.addEventListener("click", async e => {
    const action = e.target.closest("[data-message-action]")?.dataset.messageAction;
    if (!action) return;
    closeMessageMenu();
    const uid = activeChatUid;
    const ref = doc(db, "conversations", uid, "messages", messageId);
    try {
      if (action === "hide") {
        const patch = { hiddenFor: arrayUnion(auth.currentUser.uid) };
        if (!admin) patch.studentDeletedForMe = true;
        await updateDoc(ref, patch);
      } else if (action === "everyone" && admin) {
        if (confirm("Delete this message for everyone?")) await deleteDoc(ref);
      } else if (action === "edit" && (admin || own)) {
        const next = prompt("Edit message:", messageText);
        if (next === null) return;
        const value = next.trim();
        if (!value) return notice("Message cannot be empty.", true);
        if (value.length > 2000) return notice("Message must be 2000 characters or fewer.", true);
        await updateDoc(ref, { text: value, editedAt: serverTimestamp() });
      }
    } catch (ex) {
      notice("Message action failed: " + err(ex), true);
    }
  });
}

async function clearChatForMe() {
  const user = auth.currentUser, uid = isAdmin(user) ? activeChatUid : user?.uid;
  if (!user || !uid) return notice("Choose a student conversation first.", true);
  if (!confirm("Clear this entire chat only for you? The other person will still see their messages.")) return;
  try {
    const snap = await getDocs(query(collection(db, "conversations", uid, "messages"), orderBy("createdAt", "asc")));
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 20) {
      const batch = docs.slice(i, i + 20).map(d => {
        const patch = { hiddenFor: arrayUnion(user.uid) };
        if (!isAdmin(user)) patch.studentDeletedForMe = true;
        return updateDoc(d.ref, patch);
      });
      await Promise.all(batch);
    }
    notice("Chat cleared for you.");
  } catch (ex) {
    notice("Chat could not be cleared: " + err(ex), true);
  }
}

async function sendChatMessage(e) {
  e.preventDefault();
  const user = auth.currentUser, textValue = $("chatInput").value.trim();
  if (!user || !textValue || textValue.length > 2000) return;
  const admin = isAdmin(user), uid = admin ? activeChatUid : user.uid;
  if (!uid) {
    notice("Choose a student conversation first.", true);
    return;
  }
  const btn = $("chatSend");
  btn.disabled = true;
  btn.textContent = "Sending…";
  try {
    let student = admin ? cachedStudents.find(s => s.uid === uid) : profile;
    if (!student && admin) student = await getProfile(uid);
    const msgRef = collection(db, "conversations", uid, "messages");
    await addDoc(msgRef, {
      text: textValue,
      senderUid: user.uid,
      senderRole: admin ? "admin" : "student",
      createdAt: serverTimestamp(),
      readByAdmin: false,
      readByStudent: false
    });
    await setDoc(doc(db, "conversations", uid), {
      studentUid: uid,
      studentName: student?.name || "Student",
      studentEmail: student?.email || "",
      lastMessage: textValue,
      lastSenderRole: admin ? "admin" : "student",
      updatedAt: serverTimestamp()
    }, { merge: true });
    $("chatInput").value = "";
  } catch (ex) {
    notice("Message could not be sent: " + err(ex), true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Send";
  }
}

function setupChatForUser(user) {
  ensureChatUI();
  stopChatListeners();
  $("chatLauncher").classList.toggle("hidden", !user);
  if (!user) {
    toggleChat(false);
    return;
  }
  if (isAdmin(user)) {
    $("chatNote").classList.add("hidden");
    if (chatIsOpen) loadAdminConversations();
  } else {
    openStudentChat();
    $("chatNote").classList.remove("hidden");
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && auth.currentUser && !isAdmin(auth.currentUser) && chatIsOpen) openStudentChat();
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    stopTrackPlayback();
    setupChatForUser(null);
    stopPresence();
    if (presenceRefreshTimer) {
      clearInterval(presenceRefreshTimer);
      presenceRefreshTimer = null;
    }
    showView("authView");
    showForm("loginForm");
    return;
  }
  try {
    setupChatForUser(user);
    if (isAdmin(user)) {
      stopPresence();
      await renderAdmin();
      if (presenceRefreshTimer) clearInterval(presenceRefreshTimer);
      presenceRefreshTimer = setInterval(() => renderAdmin().catch(console.warn), 60000);
      return;
    }
    if (presenceRefreshTimer) {
      clearInterval(presenceRefreshTimer);
      presenceRefreshTimer = null;
    }
    const p = await getProfile(user.uid);
    if (!p || p.role !== "student" || p.status !== "approved") {
      await signOut(auth);
      showView("authView");
      showForm("loginForm");
      notice(p?.status === "pending" ? "Your registration is awaiting administrator approval." : "Account profile not found. Contact the administrator.", true);
      return;
    }
    startPresence(user, p);
    await renderStudent(p);
  } catch (ex) {
    await signOut(auth);
    showView("authView");
    showForm("loginForm");
    notice(err(ex), true);
  }
});
